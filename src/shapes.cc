#include <node.h>
#include <algorithm>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <string_view>
#include <utility>

namespace {
using namespace v8;

// shortcut: use JS when one-byte keys plus the pivot exceed 16 KiB or context exceeds eight.
struct SetWindow {
  static constexpr uint32_t maxContext = 8;
  struct Key {
    std::string_view text;
    uint32_t index;
  };
  Isolate* isolate;
  uint32_t context;
  char bytes[16384];
  size_t used = 0;
  std::string_view pivot;
  struct Side {
    Key keys[maxContext];
    uint32_t size = 0;
  } before, after;
  uint32_t rank = 0;
  bool valid = true;

  SetWindow(Isolate* iso, uint32_t n) : isolate(iso), context(n) {}

  bool read(Local<Value> value, std::string_view& text) {
    if (!value->IsString()) return false;
    auto s = value.As<String>();
    size_t n = s->Length();
    if (n > sizeof(bytes) - used || !s->IsOneByte()) return false;
    s->WriteOneByteV2(isolate, 0, n, reinterpret_cast<uint8_t*>(bytes + used));
    text = {bytes + used, n};
    used += n;
    return true;
  }

  bool add(uint32_t i, Local<Value> value) {
    Key key;
    if (!read(value, key.text)) return false;
    int order = 0;
    if (key.text.size() >= 4 && pivot.size() >= 4)
      order = std::memcmp(key.text.data(), pivot.data(), 4);
    if (!order) order = key.text.compare(pivot);
    if (!order) return true;
    bool lower = order < 0;
    if (lower) ++rank;
    auto& side = lower ? before : after;
    uint32_t j = side.size;
    while (j && (lower ? key.text > side.keys[j - 1].text : key.text < side.keys[j - 1].text)) {
      if (j < context) side.keys[j] = side.keys[j - 1];
      --j;
    }
    if (j < context) {
      key.index = i;
      side.keys[j] = key;
      if (side.size < context) ++side.size;
    }
    return true;
  }
};

void setWindow(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsArray() || !args[2]->IsUint32()) return;
  Isolate* isolate = args.GetIsolate();
  SetWindow window{isolate, args[2].As<Uint32>()->Value()};
  if (window.context > std::size(window.before.keys) || !window.read(args[1], window.pivot)) return;
  auto scan = [](uint32_t i, Local<Value> value, void* data) {
    auto& window = *static_cast<SetWindow*>(data);
    window.valid = window.add(i, value);
    return window.valid ? Array::CallbackResult::kContinue : Array::CallbackResult::kBreak;
  };
  auto result = args[0].As<Array>()->Iterate(isolate->GetCurrentContext(), scan, &window);
  if (result.IsNothing() || !window.valid || std::memchr(window.bytes, '\n', window.used) ||
      std::memchr(window.bytes, '"', window.used) || std::memchr(window.bytes, '\\', window.used)) return;
  Local<Value> indices[2 * SetWindow::maxContext + 1];
  int n = 0;
  indices[n++] = Integer::NewFromUnsigned(isolate, window.rank);
  for (auto side : {&window.before, &window.after})
    for (uint32_t i = 0; i < side->size; ++i)
      indices[n++] = Integer::NewFromUnsigned(isolate, side->keys[i].index);
  args.GetReturnValue().Set(Array::New(isolate, indices, n));
}

void sameShape(const FunctionCallbackInfo<Value>& args) {
  TypecheckWitness shape(args.GetIsolate());
  shape.Update(args[0]);
  args.GetReturnValue().Set(shape.Matches(args[1]));
}

void plainPair(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsString() || !args[1]->IsString()) return;
  // Comparing handles avoids flattening fresh concatenations for a cache lookup.
  if (args.Length() == 5 && args[0] == args[2] && args[1] == args[3]) {
    args.GetReturnValue().Set(args[4]);
    return;
  }
  auto a = args[0].As<String>(), b = args[1].As<String>();
  const size_t n = a->Length(), m = b->Length();
  uint8_t bytes[512];
  if (!n || !m || n > sizeof(bytes) / 2 || m > sizeof(bytes) / 2 || !a->IsOneByte() || !b->IsOneByte()) return;
  a->WriteOneByteV2(args.GetIsolate(), 0, n, bytes);
  b->WriteOneByteV2(args.GetIsolate(), 0, m, bytes + n);
  if (bytes[0] == bytes[n] && !std::memchr(bytes, '\n', n + m)) args.GetReturnValue().Set(true);
}

struct RowCheck {
  TypecheckWitness shape;
  bool matched = true;
};

Array::CallbackResult visit(uint32_t, Local<Value> value, void* data) {
  auto& check = *static_cast<RowCheck*>(data);
  if (check.shape.Matches(value)) return Array::CallbackResult::kContinue;
  check.matched = false;
  return Array::CallbackResult::kBreak;
}

// The first argument is a packed array literal from the caller's realm.
void match(const FunctionCallbackInfo<Value>& args) {
  if ((args.Length() != 4 && args.Length() != 3) || !args[0]->IsArray() || !args[1]->IsArray() ||
      !args[2]->IsArray()) return;
  Isolate* isolate = args.GetIsolate();
  TypecheckWitness packed(isolate);
  packed.Update(args[0]);
  if (!packed.Matches(args[1]) || !packed.Matches(args[2])) return;

  if (args.Length() == 3) {
    args.GetReturnValue().Set(true);
    return;
  }
  RowCheck check{TypecheckWitness(isolate)};
  check.shape.Update(args[3]);
  for (int i : {1, 2}) {
    auto result = args[i].As<Array>()->Iterate(isolate->GetCurrentContext(), visit, &check);
    if (result.IsNothing() || !check.matched) return;
  }
  args.GetReturnValue().Set(true);
}

// Probe the middle first to reject long lines with common prefixes inline.
bool sameLine(const void* left, const void* right, size_t length) {
  if (length >= 16) {
    const auto a = static_cast<const uint8_t*>(left) + length / 2;
    const auto b = static_cast<const uint8_t*>(right) + length / 2;
    if (std::memcmp(a, b, 8)) return false;
  }
  return !std::memcmp(left, right, length);
}

// Copy short strings in batches so V8 needn't flatten each concatenation for a regexp.
struct TextBatch {
  explicit TextBatch(Isolate* iso) : isolate(iso) {}

  Isolate* isolate;
  size_t used = 0;
  bool valid = true;

  bool distinct = true;
  bool allowControls = false;
  size_t previous = 0;
  uint8_t bytes[4096];

  bool printable() const {
    if (allowControls) return !std::memchr(bytes, '\\', used);
    uint8_t low = 255, high = 0;
    for (size_t i = 0; i < used; ++i) {
      const uint8_t c = bytes[i];
      low = std::min(low, c);
      high = std::max<uint8_t>(high, c == '\\' ? 127 : c);
    }
    return low >= 32 && high <= 126;
  }

  template<bool checkNeighbors = false>
  bool append(Local<Value> value) {
    if (!value->IsString()) return false;
    auto line = value.As<String>();
    const size_t length = line->Length();
    // Blank lines omit the indicator space and need the general renderer.
    if (checkNeighbors && !length) return false;
    // Low bytes preserve controls and backslashes. Collisions only cause fallback,
    // since JS renders the original strings and equal strings have equal low bytes.
    if (used + length > sizeof(bytes)) [[unlikely]] {
      if (length > sizeof(bytes) || !printable()) return false;
      if constexpr (checkNeighbors) {
        if (previous + length > sizeof(bytes)) return false;
        std::memmove(bytes, bytes + used - previous, previous);
        used = previous;
      } else used = 0;
    }
    const auto current = bytes + used;
    used += length;
    line->WriteOneByteV2(isolate, 0, length, current);
    if constexpr (checkNeighbors) {
      if (previous == length && sameLine(current - length, current, length)) distinct = false;
      previous = length;
    }
    return true;
  }
};

template<bool checkNeighbors>
void plainLines(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsArray()) return;
  TextBatch batch{args.GetIsolate()};
  batch.allowControls = args[1]->IsTrue();
  auto collect = [](uint32_t, Local<Value> value, void* data) {
    auto& batch = *static_cast<TextBatch*>(data);
    if (batch.append<checkNeighbors>(value)) return Array::CallbackResult::kContinue;
    batch.valid = false;
    return Array::CallbackResult::kBreak;
  };
  auto result = args[0].As<Array>()->Iterate(batch.isolate->GetCurrentContext(), collect, &batch);
  // A duplicate still permits plain rendering after JS checks the edited positions.
  if (!result.IsNothing() && batch.valid && batch.printable()) args.GetReturnValue().Set(batch.distinct);
}

constexpr size_t maxFormatBytes = 512;

// Chalk supplies the template’s control bytes, so only input lines need escaping.
template<bool escapeControls>
struct Patch {
  Patch(Isolate* iso, const uint8_t* data, size_t size)
      : isolate(iso), format(data), length(size) {}

  explicit Patch(Isolate* iso, Local<ArrayBuffer> buffer)
      : Patch(iso, static_cast<const uint8_t*>(buffer->Data()), buffer->ByteLength()) {}

  Isolate* isolate;
  uint8_t bytes[4096];
  size_t used = 0;
  int64_t deletion = -1;
  std::string_view previous, removed;
  const uint8_t* format;
  size_t cursor = 0, length;

  void finish(const FunctionCallbackInfo<Value>& args) {
    if (!separator() || cursor != length) return;
    Local<String> text;
    if (String::NewFromOneByte(isolate, bytes, NewStringType::kNormal, used).ToLocal(&text))
      args.GetReturnValue().Set(text);
  }

  // The inserted line follows the deletion, so its next neighbor is two slots away.
  bool checkLine(int index, size_t start) {
    std::string_view line(reinterpret_cast<const char*>(bytes + start), used - start);
    if (index == deletion) {
      if (line == previous) return false;
      removed = line;
    }
    previous = line;
    return index != deletion + 2 || line != removed;
  }

  bool separator() {
    if (cursor == length) return false;
    const size_t count = format[cursor++];
    if (count > length - cursor || count > sizeof(bytes) - used) return false;
    // Chalk's style delimiters are usually four or five bytes.
    if (count == 4) std::memcpy(bytes + used, format + cursor, 4);
    else if (count == 5) std::memcpy(bytes + used, format + cursor, 5);
    else std::memcpy(bytes + used, format + cursor, count);
    cursor += count;
    used += count;
    return true;
  }

  bool append(uint32_t index, Local<Value> value) {
    if (!separator() || cursor == length || !value->IsString()) return false;
    auto line = value.As<String>();
    const size_t n = line->Length();
    if (!n || !line->IsOneByte() || n > sizeof(bytes) - used) return false;
    const size_t start = used, end = used + n;
    line->WriteOneByteV2(isolate, 0, n, bytes + used);
    if (escapeControls && deletion >= 0 && index == deletion + 1 && std::memchr(bytes + used, '\\', n)) return false;
    // Overlap the last block for plain lines. Escaping needs the first control's offset.
    while (end - used >= 16 || (!escapeControls && n >= 16 && used < end)) {
      const size_t at = std::min(used, end - 16);
      unsigned char bad = 0;
      for (size_t j = 0; j < 16; ++j) {
        const auto c = bytes[at + j];
        bad |= (c < 32) | (c > 126);
      }
      if (bad) {
        if (!escapeControls) return false;
        break;
      }
      used = at + 16;
    }
    while (used < end && bytes[used] >= 32 && bytes[used] <= 126) ++used;
    if (used == end) return !escapeControls || deletion < 0 || checkLine(index, start);
    if (!escapeControls) return false;
    // Each remaining byte can expand to four bytes. Keep unread input ahead of the writer.
    const size_t remaining = end - used;
    if (remaining * 4 > sizeof(bytes) - used) return false;
    auto raw = bytes + used;
    if (remaining > 1) {
      raw += 3 * remaining;
      std::memcpy(raw, bytes + used, remaining);
    }
    constexpr char hex[] = "0123456789abcdef";
    for (size_t i = 0; i < remaining; ++i) {
      const auto c = raw[i];
      if (c == '\n' || c == '\r') return false;
      if (c == '\t' || (c >= 32 && c <= 126) || c >= 160) {
        bytes[used++] = c;
      } else {
        bytes[used++] = '\\';
        if (c == 8 || c == 11 || c == 12) bytes[used++] = c == 8 ? 'b' : c == 11 ? 'v' : 'f';
        else {
          bytes[used++] = 'x';
          bytes[used++] = hex[c >> 4];
          bytes[used++] = hex[c & 15];
        }
      }
    }
    return deletion < 0 || checkLine(index, start);
  }
};

// Count template controls in short blocks so the inner sum fits in one byte.
uint32_t controlCount(const uint8_t* bytes, size_t length) {
  uint32_t count = 0;
  size_t i = 0;
  for (; i + 128 <= length; i += 128) {
    uint8_t block = 0;
    for (size_t j = 0; j < 128; ++j) {
      const auto c = bytes[i + j];
      block += (static_cast<uint8_t>(c - 32) > 94) | (c == '\\');
    }
    count += block;
  }
  for (; i < length; ++i) {
    const auto c = bytes[i];
    count += (c < 32) | (c > 126) | (c == '\\');
  }
  return count;
}

using WindowBytes = std::unique_ptr<uint8_t, decltype(&std::free)>;

struct Window {
  Isolate* isolate;
  const uint8_t *cursor, *end;
  TypecheckWitness oneByte{isolate};
  // shortcut: larger windows or wide strings use the JS renderer.
  static constexpr size_t capacity = 65536;
  WindowBytes bytes{static_cast<uint8_t*>(std::malloc(capacity)), std::free};
  size_t used = 0;
  std::string_view previous, removed;
  uint32_t next = UINT32_MAX;

  bool append(uint32_t i, Local<Value> value) {
    if (cursor == end || !value->IsString()) return false;
    auto line = value.As<String>();
    if (!oneByte.Matches(value)) {
      if (!line->IsOneByte()) return false;
      if (!i) oneByte.Update(value);
    }
    const uint8_t key = *cursor++;
    const size_t width = key & 127;
    const size_t n = line->Length();
    const size_t start = used + width;
    used = start + n;
    if (!n || used > capacity) return false;
    auto p = bytes.get() + start;
    // Plain and colored separators have fixed widths except at patch headings.
    if (width == 3) std::memcpy(p - width, cursor, 3);
    else if (width == 12) std::memcpy(p - width, cursor, 12);
    else if (width == 13) std::memcpy(p - width, cursor, 13);
    else std::memcpy(p - width, cursor, width);
    cursor += width;
    line->WriteOneByteV2(isolate, 0, n, p);
    std::string_view current(reinterpret_cast<const char*>(p), n);
    // The high bit marks a deletion. Its right neighbor follows the insertion.
    if (key & 128) {
      if (previous.size() == n && sameLine(previous.data(), p, n)) return false;
      removed = current;
      next = i + 2;
    } else if (i == next && removed.size() == n && sameLine(removed.data(), p, n)) return false;
    previous = current;
    return true;
  }
};

class WindowText final : public String::ExternalOneByteStringResource {
 public:
  WindowText(WindowBytes storage, size_t size) : storage_(std::move(storage)), size_(size) {}
  const char* data() const override { return reinterpret_cast<const char*>(storage_.get()); }
  size_t length() const override { return size_; }

 private:
  WindowBytes storage_;
  size_t size_;
};

void fillWindow(const FunctionCallbackInfo<Value>& args) {
  if (!args.Length() || !args[0]->IsUint32()) return;
  auto buffer = args.Data().As<ArrayBuffer>();
  if (!buffer->ByteLength()) return;
  const auto format = static_cast<const uint8_t*>(buffer->Data());
  Window window{args.GetIsolate(), format, format + buffer->ByteLength()};
  if (!window.bytes) return;
  for (int i = 1; i < args.Length(); ++i)
    if (!window.append(i - 1, args[i])) return;
  if (window.cursor != window.end) return;
  const auto bytes = window.bytes.get();
  if (controlCount(bytes, window.used) != args[0].As<Uint32>()->Value()) return;
  Local<String> text;
  if (window.used < Window::capacity / 2) {
    if (!String::NewFromOneByte(window.isolate, bytes, NewStringType::kNormal, window.used).ToLocal(&text)) return;
  } else {
    // Trim the output before transferring ownership. V8 accounts only for the string length.
    auto original = window.bytes.release();
    auto trimmed = static_cast<uint8_t*>(std::realloc(original, window.used));
    window.bytes.reset(trimmed ? trimmed : original);
    if (!trimmed) return;
    auto resource = std::make_unique<WindowText>(std::move(window.bytes), window.used);
    if (!String::NewExternalOneByte(window.isolate, resource.get()).ToLocal(&text)) return;
    resource.release();
  }
  args.GetReturnValue().Set(text);
}

void fillEscaped(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsString() || !args[1]->IsArray() || !args[2]->IsInt32()) return;
  auto source = args[0].As<String>();
  uint8_t format[maxFormatBytes];
  const size_t size = source->Length();
  if (size > sizeof(format) || !source->IsOneByte()) return;
  source->WriteOneByteV2(args.GetIsolate(), 0, size, format);
  Patch<true> patch{args.GetIsolate(), format, size};
  patch.deletion = args[2].As<Int32>()->Value();
  auto append = [](uint32_t index, Local<Value> value, void* data) {
    auto& patch = *static_cast<Patch<true>*>(data);
    if (patch.append(index, value)) return Array::CallbackResult::kContinue;
    patch.length = 0;
    return Array::CallbackResult::kBreak;
  };
  auto result = args[1].As<Array>()->Iterate(patch.isolate->GetCurrentContext(), append, &patch);
  if (!result.IsNothing() && patch.length) patch.finish(args);
}

// JS already checked that the candidate lines differ. A different handle elsewhere
// can still mean equal text, so return to JS for an exact comparison on a miss.
void renderSingle(const FunctionCallbackInfo<Value>& args) {
  if (!args.This()->IsArray()) return;
  auto right = args.This().As<Array>();
  if (right->Length() != static_cast<uint32_t>(args.Length())) return;
  Patch<false> patch{args.GetIsolate(), args.Data().As<ArrayBuffer>()};
  if (patch.length < 2) return;
  struct Scan {
    Patch<false>& patch;
    const FunctionCallbackInfo<Value>& left;
    uint32_t at, context, count = 0;
  } scan{patch, args, patch.format[0], patch.format[1]};
  if (scan.at >= right->Length()) return;
  patch.cursor = 2;
  auto append = [](uint32_t i, Local<Value> line, void* data) {
    auto& scan = *static_cast<Scan*>(data);
    auto left = scan.left[i];
    if (i != scan.count || !left->IsString()) return Array::CallbackResult::kBreak;
    if (i == scan.at) {
      if (!scan.patch.append(i, left) || !scan.patch.append(i, line)) return Array::CallbackResult::kBreak;
    } else if (left != line || (i + scan.context >= scan.at && i <= scan.at + scan.context &&
                               !scan.patch.append(i, left))) return Array::CallbackResult::kBreak;
    ++scan.count;
    return Array::CallbackResult::kContinue;
  };
  auto result = right->Iterate(patch.isolate->GetCurrentContext(), append, &scan);
  if (!result.IsNothing() && scan.count == right->Length()) patch.finish(args);
}

void bindFormat(const FunctionCallbackInfo<Value>& args, FunctionCallback callback, size_t limit = maxFormatBytes) {
  if (!args[0]->IsString()) return;
  // Keep the template private to the renderer. An empty template selects JS fallback.
  auto isolate = args.GetIsolate();
  auto source = args[0].As<String>();
  const size_t length = source->Length();
  const size_t size = length <= limit && source->IsOneByte() ? length : 0;
  auto buffer = ArrayBuffer::New(isolate, size);
  if (size) {
    auto bytes = static_cast<uint8_t*>(buffer->Data());
    source->WriteOneByteV2(isolate, 0, size, bytes);
    if (callback == fillWindow) {
      // Each separator has one length byte. Validate the private template once.
      size_t i = 0;
      while (i < size) i += 1 + (bytes[i] & 127);
      if (i != size) buffer = ArrayBuffer::New(isolate, 0);
    }
  }
  Local<Function> render;
  if (Function::New(isolate->GetCurrentContext(), callback, buffer).ToLocal(&render))
    args.GetReturnValue().Set(render);
}

void createWindow(const FunctionCallbackInfo<Value>& args) {
  bindFormat(args, fillWindow, 32 * 1024);
}

// Only the longer string needs highlighting for a single insertion or deletion.
template<bool added>
void highlightEdit(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsString() || !args[1]->IsString()) return;
  auto a = args[0].As<String>(), b = args[1].As<String>();
  const size_t n = a->Length(), m = b->Length();
  uint8_t scratch[256], y[256];
  Patch<false> patch{args.GetIsolate(), args.Data().As<ArrayBuffer>()};
  if (!n || n >= m || m > sizeof(y) || !a->IsOneByte() || !b->IsOneByte()) return;
  // For insertions the shorter string is already the first output line.
  static_assert(maxFormatBytes + sizeof(y) <= sizeof(patch.bytes));
  if (added && !patch.separator()) return;
  auto x = added ? patch.bytes + patch.used : scratch;
  a->WriteOneByteV2(patch.isolate, 0, n, x);
  b->WriteOneByteV2(patch.isolate, 0, m, y);
  if (std::memchr(y, '\n', m) || std::memchr(y, 27, m)) return;
  size_t at = 0;
  while (at < n && x[at] == y[at]) ++at;
  const size_t end = at + (m - n);
  // Semantic cleanup can slide the edit left over a repeated character.
  if ((at && at < n && x[at - 1] == y[end - 1]) || std::memcmp(x + at, y + end, n - at)) return;
  // Both input strings and the entire template fit in the patch buffer.
  auto append = [&](const uint8_t* bytes, size_t count) {
    if (!patch.separator() || count > sizeof(patch.bytes) - patch.used) return false;
    std::memcpy(patch.bytes + patch.used, bytes, count);
    patch.used += count;
    return true;
  };
  if (added) patch.used += n;
  if (!append(y, at) || !append(y + at, m - n) || !append(y + end, n - at)) return;
  if (!added && !append(x, n)) return;
  patch.finish(args);
}

void createSingle(const FunctionCallbackInfo<Value>& args) {
  bindFormat(args, renderSingle);
}

void createHighlight(const FunctionCallbackInfo<Value>& args) {
  bindFormat(args, args[1]->IsTrue() ? highlightEdit<true> : highlightEdit<false>);
}

// Only the received string needs flattening for slices. Copying the expected bytes saves V8 heap space.
void verifyInsertion(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsString() || !args[1]->IsString() || !args[2]->IsUint32()) return;
  auto a = args[0].As<String>(), b = args[1].As<String>();
  const size_t n = a->Length(), m = b->Length(), at = args[2].As<Uint32>()->Value();
  if (!at || at >= n || n >= m || n > 131072 || !a->IsOneByte() || !b->IsOneByte()) return;
  const size_t end = at + (m - n);
  auto bytes = std::make_unique_for_overwrite<uint8_t[]>(n);
  a->WriteOneByteV2(args.GetIsolate(), 0, n, bytes.get());
  String::ValueView view(args.GetIsolate(), b);
  if (!view.is_one_byte()) return;
  const uint8_t *x = bytes.get(), *y = view.data8();
  args.GetReturnValue().Set(x[at] != y[at] && x[at - 1] != y[end - 1] &&
      !std::memcmp(x, y, at) && !std::memcmp(x + at, y + end, n - at));
}

// A rotation by d forces a unique overlap if the deleted prefix cannot match
// the first d+1 units and the final common unit cannot match the appended tail.
void rotation(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsString() || !args[1]->IsString()) return;
  auto a = args[0].As<String>(), b = args[1].As<String>();
  const int n = a->Length();
  uint8_t y[8192];
  if (n < 33 || n > 8192 || n != b->Length() || !a->IsOneByte() || !b->IsOneByte()) return;
  b->WriteOneByteV2(args.GetIsolate(), 0, n, y);
  String::ValueView source(args.GetIsolate(), a);
  if (!source.is_one_byte()) return;
  const auto x = source.data8();
  int d = 0;
  while (d < 9 && x[d] != y[0]) ++d;
  if (!d || d == 9 || std::memcmp(x + d, y, n - d) || std::memcmp(x, y + n - d, d)) return;
  for (int i = 0; i < d; ++i)
    if (x[i] == x[n - 1] || std::memchr(y, x[i], d + 1)) return;
  args.GetReturnValue().Set(d);
}

// Distinct printable lines in the first period preserve the cached Myers token IDs.
void plainPeriod(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsArray() || !args[1]->IsUint32() || !args[2]->IsUint32()) return;
  const size_t width = args[1].As<Uint32>()->Value(), period = args[2].As<Uint32>()->Value();
  auto rows = args[0].As<Array>();
  const size_t length = width * rows->Length();
  if (!width || period < 2 || period > 16 || rows->Length() < period || length > 65536) return;
  auto buffer = std::make_unique_for_overwrite<uint8_t[]>(length);
  struct Lines {
    Isolate* isolate;
    size_t width, expected;
    uint8_t* bytes;
    size_t count = 0;
  } lines{args.GetIsolate(), width, rows->Length(), buffer.get()};
  auto scan = [](uint32_t i, Local<Value> value, void* data) {
    auto& lines = *static_cast<Lines*>(data);
    if (i != lines.count || i >= lines.expected || !value->IsString()) return Array::CallbackResult::kBreak;
    auto s = value.As<String>();
    if (!s->IsOneByte() || s->Length() != lines.width)
      return Array::CallbackResult::kBreak;
    s->WriteOneByteV2(lines.isolate, 0, lines.width, lines.bytes + i * lines.width);
    lines.count++;
    return Array::CallbackResult::kContinue;
  };
  auto result = rows->Iterate(lines.isolate->GetCurrentContext(), scan, &lines);
  if (result.IsNothing() || lines.count != lines.expected) return;
  const size_t size = width * period;
  const auto bytes = lines.bytes;
  if (std::memcmp(bytes, bytes + size, length - size)) return;
  for (size_t i = 0; i < size; ++i)
    if (bytes[i] < 32 || bytes[i] > 126 || bytes[i] == '\\') return;
  for (size_t i = width; i < size; i += width)
    for (size_t j = 0; j < i; j += width)
      if (!std::memcmp(bytes + i, bytes + j, width)) return;
  args.GetReturnValue().Set(true);
}

struct Blocks {
  TextBatch batch;
  uint32_t start, split, end;
  uint32_t tokens[2048] = {};

  bool accept(uint32_t i, Local<Value> line) {
    if (!batch.append(line)) return false;
    const auto length = size_t(line.As<String>()->Length());
    if (!length) return false;
    if (i < start || i >= end) return true;
    const auto bytes = reinterpret_cast<const char*>(batch.bytes + batch.used - length);
    const uint32_t token = std::hash<std::string_view>{}({bytes, length}) | 1;
    // Collisions and long probe chains fall back to exact string comparisons.
    for (uint32_t j = 0; j < 8; ++j) {
      auto& slot = tokens[((token >> 1) + j) % std::size(tokens)];
      if (!slot) {
        if (i < split) slot = token;
        return true;
      }
      if (slot == token) return i < split;
    }
    return false;
  }
};

// The adapter supplies a private Diff literal with both indexed fields initialized.
void cloneParts(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsObject() || args[0]->IsProxy() || !args[1]->IsUint32()) return;
  const auto length = args[1].As<Uint32>()->Value();
  if (length > 65536) return;
  auto sample = args[0].As<Object>();
  auto isolate = args.GetIsolate();
  Local<Array> parts;
  auto next = [&]() -> MaybeLocal<Value> { return sample->Clone(isolate); };
  if (Array::New(isolate->GetCurrentContext(), length, next).ToLocal(&parts))
    args.GetReturnValue().Set(parts);
}

void disjointBlocks(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsArray() || !args[1]->IsUint32() || !args[2]->IsUint32() || !args[3]->IsUint32()) return;
  Blocks blocks{TextBatch{args.GetIsolate()}, args[1].As<Uint32>()->Value(),
                args[2].As<Uint32>()->Value(), args[3].As<Uint32>()->Value()};
  auto scan = [](uint32_t i, Local<Value> line, void* data) {
    auto& blocks = *static_cast<Blocks*>(data);
    blocks.batch.valid = blocks.accept(i, line);
    return blocks.batch.valid ? Array::CallbackResult::kContinue : Array::CallbackResult::kBreak;
  };
  auto result = args[0].As<Array>()->Iterate(args.GetIsolate()->GetCurrentContext(), scan, &blocks);
  if (!result.IsNothing()) args.GetReturnValue().Set(blocks.batch.valid && blocks.batch.printable());
}
}

NODE_MODULE_INIT() {
  NODE_SET_METHOD(exports, "verifyInsertion", verifyInsertion);
  NODE_SET_METHOD(exports, "createHighlight", createHighlight);
  NODE_SET_METHOD(exports, "plainPair", plainPair);
  NODE_SET_METHOD(exports, "plainPeriod", plainPeriod);
  NODE_SET_METHOD(exports, "rotation", rotation);
  NODE_SET_METHOD(exports, "setWindow", setWindow);
  NODE_SET_METHOD(exports, "match", match);
  NODE_SET_METHOD(exports, "cloneParts", cloneParts);
  NODE_SET_METHOD(exports, "createSingle", createSingle);
  NODE_SET_METHOD(exports, "createWindow", createWindow);
  NODE_SET_METHOD(exports, "fillEscaped", fillEscaped);
  NODE_SET_METHOD(exports, "sameShape", sameShape);
  NODE_SET_METHOD(exports, "plainLines", plainLines<false>);
  NODE_SET_METHOD(exports, "plainDistinctNeighbors", plainLines<true>);
  NODE_SET_METHOD(exports, "disjointBlocks", disjointBlocks);
}
