use crate::myers::{matches, scan};
use napi::bindgen_prelude::{Env, Uint32ArraySlice, Utf16String};
use napi_derive::napi;

#[napi(catch_unwind)]
pub fn ranges<'a>(env: &'a Env, a: &[u32], b: &[u32]) -> napi::Result<Uint32ArraySlice<'a>> {
    let mut out = Vec::with_capacity(a.len().min(b.len()).min(4096));
    scan::<_, false>(a, b, 0, 0, false, 0, &mut out);
    Uint32ArraySlice::copy_from(env, out)
}

#[napi(catch_unwind)]
pub fn string_ranges(
    env: &Env,
    a: Utf16String,
    b: Utf16String,
) -> napi::Result<Uint32ArraySlice<'_>> {
    Uint32ArraySlice::copy_from(env, matches(&a, &b))
}
