//! Decision 0067's floor of j1w. The page asks `alloc` for room (three bytes
//! a character), writes the text's UTF-8 bytes there as the glue writes a
//! string, then calls `total` (P2) or `describe` (P1), which free that room.
//! `describe` leaves its answer in `OUT`, read back by the page through
//! `out_ptr` and the length `describe` gives, as a string a module returns.
//! Its layout is Rust's, not Peras's: it bounds what a reader in WebAssembly
//! reaches, not what the compiler's would (finding M046).

use serde::Deserialize;
use std::fmt::Write;

#[derive(Deserialize)]
#[allow(dead_code)]
struct Record {
    id: i32,
    name: String,
    price: f64,
    tags: Vec<String>,
}

#[derive(Deserialize)]
struct Records {
    items: Vec<Record>,
}

#[derive(Deserialize)]
struct Server {
    #[allow(dead_code)]
    host: String,
    #[allow(dead_code)]
    port: i32,
}

#[derive(Deserialize)]
enum Theme {
    Light,
    Dark,
}

#[derive(Deserialize)]
#[allow(dead_code)]
struct Settings {
    title: String,
    retries: i32,
    theme: Theme,
    servers: Vec<Server>,
    proxy: Option<String>,
}

static mut OUT: String = String::new();

/// Room for `len` bytes, which the page fills; freed by the call that reads it.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(len);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// The bytes the page wrote, taken back so that they are freed after the call.
///
/// # Safety
/// `ptr` comes from `alloc(room)` and holds `len` bytes written by the page.
unsafe fn take(ptr: *mut u8, len: usize, room: usize) -> Vec<u8> {
    unsafe { Vec::from_raw_parts(ptr, len, room) }
}

/// P2: the records read, one field summed; -1 for a text that is not `Records`.
///
/// # Safety
/// As `take`.
#[no_mangle]
pub unsafe extern "C" fn total(ptr: *mut u8, len: usize, room: usize) -> f64 {
    let bytes = unsafe { take(ptr, len, room) };
    match serde_json::from_slice::<Records>(&bytes) {
        Ok(r) => r.items.iter().map(|i| i.price).sum(),
        Err(_) => -1.0,
    }
}

/// P1: the settings read and described; the answer's length, its bytes in `OUT`.
///
/// # Safety
/// As `take`.
#[no_mangle]
pub unsafe extern "C" fn describe(ptr: *mut u8, len: usize, room: usize) -> usize {
    let bytes = unsafe { take(ptr, len, room) };
    let mut out = String::new();
    match serde_json::from_slice::<Settings>(&bytes) {
        Ok(s) => {
            let _ = match s.theme {
                Theme::Light | Theme::Dark => write!(
                    out,
                    "{}: {} servers, {} retries",
                    s.title,
                    s.servers.len(),
                    s.retries
                ),
            };
        }
        Err(e) => {
            let _ = write!(out, "invalid: {e}");
        }
    }
    let n = out.len();
    // SAFETY: the module runs on one thread; OUT is read before the next call.
    unsafe { *std::ptr::addr_of_mut!(OUT) = out };
    n
}

/// Where `describe`'s answer is.
#[no_mangle]
pub extern "C" fn out_ptr() -> *const u8 {
    // SAFETY: as in `describe`.
    unsafe { (*std::ptr::addr_of!(OUT)).as_ptr() }
}
