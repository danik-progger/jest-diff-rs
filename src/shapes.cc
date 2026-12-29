#include <node.h>

namespace {
using namespace v8;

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

// Copy short strings in batches so V8 needn't flatten each concatenation for a regexp.
struct TextBatch {
  Isolate* isolate;
  uint8_t bytes[4096];
  size_t used = 0;
  bool valid = true;

  bool printable() const {
    uint8_t bad = 0;
    for (size_t i = 0; i < used; ++i) {
      const uint8_t c = bytes[i];
      bad |= (c < 32) | (c > 126) | (c == '\\');
    }
    return bad == 0;
  }

  bool append(Local<Value> value) {
    if (!value->IsString()) return false;
    auto line = value.As<String>();
    const size_t length = line->Length();
    if (!line->IsOneByte() || length > sizeof(bytes)) return false;
    if (used + length > sizeof(bytes)) {
      if (!printable()) return false;
      used = 0;
    }
    line->WriteOneByteV2(isolate, 0, length, bytes + used);
    used += length;
    return true;
  }
};

Array::CallbackResult collect(uint32_t, Local<Value> value, void* data) {
  auto& batch = *static_cast<TextBatch*>(data);
  batch.valid = batch.append(value);
  return batch.valid ? Array::CallbackResult::kContinue : Array::CallbackResult::kBreak;
}

void plainLines(const FunctionCallbackInfo<Value>& args) {
  if (!args[0]->IsArray()) return;
  TextBatch batch{args.GetIsolate()};
  auto result = args[0].As<Array>()->Iterate(batch.isolate->GetCurrentContext(), collect, &batch);
  if (!result.IsNothing()) args.GetReturnValue().Set(batch.valid && batch.printable());
}
}

NODE_MODULE_INIT() {
  NODE_SET_METHOD(exports, "match", match);
  NODE_SET_METHOD(exports, "plainLines", plainLines);
}
