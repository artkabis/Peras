//! Decision 0065's prototypes: how the glue gives a string to a module.
//! `PERAS_PROTO_STRINGS` chooses them (`a1`, `a2`, `a3`, `s1`, `s2`, `s3`,
//! `s3b`), for the measure only; under `s0`, today's glue, nothing here
//! changes a byte.
//!
//! - views (`a1`, `s1`, `s2`, `s3`): one `Uint8Array` and one `DataView` of
//!   the memory, made again only when its buffer is not the same;
//! - area (`a2`, `s2`, `s3`): a string given to a parameter that only borrows
//!   it is written into a block kept for that parameter's place;
//! - loops (`a3`, `s3`): the characters written one by one while they are
//!   ASCII, `encodeInto` from the first that is not; under `s3b`, only for a
//!   string of at most [`BOUND`] units.
//!
//! The way back stays `TextDecoder`: on the profile of finding F318 it was
//! faster than a loop at every length registered (decision 0065, departures).

/// The parts of decision 0065 a build follows.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub(crate) struct Crossing {
    pub views: bool,
    pub area: bool,
    pub writer: Writer,
}

/// How a string is written into the module's memory.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub(crate) enum Writer {
    /// `encodeInto`, as today.
    #[default]
    Encode,
    /// A loop while the characters are ASCII (`a3`, `s3`).
    Loop,
    /// The loop for a string of at most [`BOUND`] UTF-16 units, `encodeInto`
    /// beyond (`s3b`).
    LoopBounded,
}

/// s3b's bound, read on the profile before any measure: the largest length
/// tried where the loop took at most 0.90 of `encodeInto`'s time (decision
/// 0065, departures: 0.87 at 24 units, 0.98 at 32).
pub(crate) const BOUND: usize = 24;

impl Crossing {
    /// The parts the option of `PERAS_PROTO_STRINGS` names.
    pub(crate) fn from_option(option: &str) -> Self {
        let (views, area, writer) = match option {
            "a1" | "s1" => (true, false, Writer::Encode),
            "a2" => (false, true, Writer::Encode),
            "a3" => (false, false, Writer::Loop),
            "s2" => (true, true, Writer::Encode),
            "s3" => (true, true, Writer::Loop),
            "s3b" => (true, true, Writer::LoopBounded),
            _ => (false, false, Writer::Encode),
        };
        Self {
            views,
            area,
            writer,
        }
    }

    /// The parts of the build in progress, from `PERAS_PROTO_STRINGS`: `s0`
    /// when it names no other option.
    pub(crate) fn current() -> Self {
        Self::from_option(&std::env::var("PERAS_PROTO_STRINGS").unwrap_or_default())
    }

    const fn today(self) -> bool {
        !self.views && !self.area && matches!(self.writer, Writer::Encode)
    }
}

/// `text` with `old` replaced by `new`, `old` found exactly once: the glue
/// changed under the prototype otherwise, which must not pass in silence.
fn once(text: &str, old: &str, new: &str) -> String {
    assert_eq!(
        text.matches(old).count(),
        1,
        "decision 0065's prototype no longer matches the glue at {old:?}"
    );
    text.replacen(old, new, 1)
}

/// Today's `$toStr` and `$bytesStr`, from the comment above them to `$readStr`.
const TO_STR_START: &str = "// Written straight into the module's memory: room for one byte per\n";
const READ_STR_START: &str = "const $readStr = (h) => {\n";
const TAKE_STR_START: &str = "const $takeStr = (h) => {\n";

/// The views, kept or made at each use.
fn views(kept: bool) -> &'static str {
    if kept {
        "// Decision 0065: the views of the memory, made again only when its\n\
         // buffer is not the same, after it grows.\n\
         const $view = { buf: null, u8: null, dv: null };\n\
         const $dv = () => {\n  \
         const b = $runtime.memory.buffer;\n  \
         if (b !== $view.buf) {\n    \
         $view.buf = b;\n    \
         $view.u8 = new Uint8Array(b);\n    \
         $view.dv = new DataView(b);\n  \
         }\n  \
         return $view.dv;\n\
         };\n\
         const $u8 = () => {\n  \
         $dv();\n  \
         return $view.u8;\n\
         };\n"
    } else {
        "// Decision 0065: the views of the memory, made at each use.\n\
         const $dv = () => new DataView($runtime.memory.buffer);\n\
         const $u8 = () => new Uint8Array($runtime.memory.buffer);\n"
    }
}

/// `$room`, the bytes first reserved for a string of `n` UTF-16 units, and
/// `$strInto`, the string written into a buffer that has that room.
fn writer(way: Writer) -> String {
    let choice = match way {
        Writer::LoopBounded => format!(
            "// Decision 0065, s3b: the loop for a string of at most {BOUND} units,\n\
             // encodeInto beyond, where the loop was slower on the profile.\n\
             const $room = (n) => (n <= {BOUND} ? n : n + (n >>> 3));\n\
             const $strInto = (h, text) => (text.length <= {BOUND} ? $strLoop(h, text) : $strEncode(h, text));\n"
        ),
        Writer::Loop => "const $room = (n) => n;\nconst $strInto = $strLoop;\n".to_owned(),
        Writer::Encode => {
            "const $room = (n) => n + (n >>> 3);\nconst $strInto = $strEncode;\n".to_owned()
        }
    };
    let mut js = String::new();
    if way != Writer::Encode {
        js.push_str(LOOP);
    }
    js.push_str(ENCODE);
    js.push_str(&choice);
    js
}

/// The string written by a loop while its characters are ASCII.
const LOOP: &str = "// Decision 0065: one byte a character while they are ASCII, written\n\
         // by a loop; from the first that is not, encodeInto with room for 3\n\
         // bytes a character left. The buffer has room for one byte a unit.\n\
         const $strLoop = (h, text) => {\n  \
         const n = text.length;\n  \
         let v = $dv();\n  \
         const u8 = $u8();\n  \
         const at = v.getUint32(h + 8, true);\n  \
         let i = 0;\n  \
         for (; i < n; i++) {\n    \
         const c = text.charCodeAt(i);\n    \
         if (c > 0x7f) break;\n    \
         u8[at + i] = c;\n  \
         }\n  \
         v.setUint32(h, i, true);\n  \
         if (i === n) return h;\n  \
         const room = (n - i) * 3;\n  \
         $runtime.buf_reserve(h, room, 1, 0);\n  \
         v = $dv();\n  \
         const from = v.getUint32(h + 8, true) + i;\n  \
         const { written } = $encoder.encodeInto(text.slice(i), $u8().subarray(from, from + room));\n  \
         v.setUint32(h, i + written, true);\n  \
         return h;\n\
         };\n";

/// Today's way: room for one byte per character and an eighth more first,
/// enough for English or French in one block; then, if needed, for 3 bytes
/// per character left.
const ENCODE: &str = "const $strEncode = (h, text) => {\n  \
         let room = $room(text.length);\n  \
         let rest = text;\n  \
         let done = 0;\n  \
         for (;;) {\n    \
         const v = $dv();\n    \
         const at = v.getUint32(h + 8, true) + done;\n    \
         const { read, written } = $encoder.encodeInto(rest, $u8().subarray(at, at + room));\n    \
         done += written;\n    \
         v.setUint32(h, done, true);\n    \
         if (read === rest.length) return h;\n    \
         rest = rest.slice(read);\n    \
         room = rest.length * 3;\n    \
         $runtime.buf_reserve(h, room, 1, 0);\n  \
         }\n\
         };\n";

/// `$toStr` and `$bytesStr` over the views, and, with an area, `$lendStr`,
/// `$endStr` and `$freeAreas`.
fn to_str(area: bool) -> String {
    let mut js = String::from(
        "// Bytes are copied as they are, then checked to be UTF-8 as a fatal\n\
         // TextDecoder checks them, with no string made (decision 0020).\n\
         const $toStr = (text) => {\n  \
         if (text instanceof Uint8Array) return $bytesStr(text);\n  \
         return $strInto($runtime.buf_new($room(text.length), 1, 0), text);\n\
         };\n\
         const $bytesStr = (given) => {\n  \
         // A byte order mark at the start is no character, as a TextDecoder\n  \
         // drops it (finding F217).\n  \
         const text = given.length >= 3 && given[0] === 0xef && given[1] === 0xbb && given[2] === 0xbf ? given.subarray(3) : given;\n  \
         // A view of the module's own memory would be detached as it grows.\n  \
         const bytes = text.buffer === $runtime.memory.buffer ? text.slice() : text;\n  \
         const h = $runtime.buf_new(bytes.length, 1, 0);\n  \
         const v = $dv();\n  \
         const at = v.getUint32(h + 8, true);\n  \
         $u8().set(bytes, at);\n  \
         v.setUint32(h, bytes.length, true);\n  \
         if ($runtime.str_check_utf8(h)) return h;\n  \
         $runtime.buf_release(h, 0);\n  \
         throw new TypeError(\"Peras: the bytes given as a String are not UTF-8\");\n\
         };\n",
    );
    if area {
        js.push_str(
            "// Decision 0065: a string a function only borrows is written into a\n\
             // block kept for its parameter's place, its length set again at each\n\
             // call. A call that comes in while the block is in use, a callback\n\
             // calling the module again, takes a block of its own, as bytes do.\n\
             const $areas = [];\n\
             const $lendStr = (text, slot) => {\n  \
             let a = $areas[slot];\n  \
             if (a === undefined) {\n    \
             a = { h: 0, busy: false };\n    \
             $areas[slot] = a;\n  \
             }\n  \
             if (a.busy || text instanceof Uint8Array) return $toStr(text);\n  \
             if (a.h === 0) a.h = $runtime.buf_new(0, 1, 0);\n  \
             a.busy = true;\n  \
             const v = $dv();\n  \
             v.setUint32(a.h, 0, true);\n  \
             const room = $room(text.length);\n  \
             if (v.getUint32(a.h + 4, true) < room) $runtime.buf_reserve(a.h, room, 1, 0);\n  \
             return $strInto(a.h, text);\n\
             };\n\
             const $endStr = (slot, h) => {\n  \
             const a = $areas[slot];\n  \
             if (a !== undefined && a.busy && a.h === h) a.busy = false;\n  \
             else $runtime.buf_release(h, 0);\n\
             };\n\
             // The blocks no call uses, released before the live blocks are\n\
             // counted: they are the glue's, not the program's.\n\
             const $freeAreas = () => {\n  \
             for (const a of $areas) {\n    \
             if (a !== undefined && a.h !== 0 && !a.busy) {\n      \
             $runtime.buf_release(a.h, 0);\n      \
             a.h = 0;\n    \
             }\n  \
             }\n\
             };\n",
        );
    }
    js
}

/// Today's `$readStr` over the views.
const READ_STR: &str = "const $readStr = (h) => {\n  \
     const v = $dv();\n  \
     const n = v.getUint32(h, true);\n  \
     const at = v.getUint32(h + 8, true);\n  \
     const bytes = $u8().subarray(at, at + n);\n  \
     // A decoder reads no shared memory: a copy of it, with threads.\n  \
     return $decoder.decode(bytes.buffer instanceof ArrayBuffer ? bytes : bytes.slice());\n\
     };\n";

/// The heap's helpers under `crossing`: `helpers` itself under `s0`.
pub(crate) fn helpers(helpers: &str, crossing: Crossing) -> String {
    if crossing.today() {
        return helpers.to_owned();
    }
    let start = helpers.find(TO_STR_START);
    let read = helpers.find(READ_STR_START);
    let take = helpers.find(TAKE_STR_START);
    assert!(
        start.is_some() && read.is_some() && take.is_some(),
        "decision 0065's prototype no longer finds the string helpers in the glue"
    );
    let (Some(start), Some(read), Some(take)) = (start, read, take) else {
        return helpers.to_owned();
    };
    assert!(
        start < read && read < take,
        "decision 0065's prototype finds the string helpers out of order"
    );
    let mut js = String::with_capacity(helpers.len() + 4096);
    js.push_str(&helpers[..start]);
    js.push_str(views(crossing.views));
    js.push_str(&writer(crossing.writer));
    js.push_str(&to_str(crossing.area));
    if crossing.views {
        js.push_str(READ_STR);
    } else {
        js.push_str(&helpers[read..take]);
    }
    js.push_str(&helpers[take..]);
    if crossing.views {
        // The arrays' views too: every reading and writing of the glue goes
        // through the views kept (decision 0065, s1).
        js = once(
            &js,
            "const view = new DataView($runtime.memory.buffer);\n  \
             new Uint8Array($runtime.memory.buffer, view.getUint32(h + 8, true), init * size).fill(0);\n",
            "const view = $dv();\n  \
             const at = view.getUint32(h + 8, true);\n  \
             $u8().fill(0, at, at + init * size);\n",
        );
        js = once(
            &js,
            "get length() { return new DataView($runtime.memory.buffer).getUint32(this.#check(), true); }",
            "get length() { return $dv().getUint32(this.#check(), true); }",
        );
        js = js.replace("new DataView($runtime.memory.buffer)", "$dv()");
    }
    js
}

/// The argument a borrowed string parameter becomes, and what follows the
/// call, under `crossing`: the slot is a mark numbered once the wrapper is
/// written ([`number_slots`]).
pub(crate) fn lend(crossing: Crossing, text: &str, buffer: &str) -> (String, String) {
    if crossing.area {
        let slot = format!("%slot:{buffer}%");
        (
            format!("const {buffer} = $lendStr({text}, {slot});"),
            format!("$endStr({slot}, {buffer});"),
        )
    } else {
        (
            format!("const {buffer} = $toStr({text});"),
            format!("$runtime.buf_release({buffer}, 0);"),
        )
    }
}

/// `wrapper` with each of its slot marks replaced by a number of its own,
/// counted from `next` over the whole loader.
pub(crate) fn number_slots(wrapper: &str, next: &mut usize) -> String {
    let mut js = wrapper.to_owned();
    while let Some(at) = js.find("%slot:") {
        let Some(len) = js[at + 1..].find('%') else {
            break;
        };
        let mark = js[at..at + len + 2].to_owned();
        js = js.replace(&mark, &next.to_string());
        *next += 1;
    }
    js
}

/// `__perasHeap`'s counts under `crossing`: the areas released first.
pub(crate) fn heap_counts(crossing: Crossing) -> (&'static str, &'static str) {
    if crossing.area {
        (
            "() => {\n    $freeAreas();\n    return $runtime.live_count();\n  }",
            "() => {\n    $freeAreas();\n    return $runtime.check_leaks();\n  }",
        )
    } else {
        (
            "() => $runtime.live_count()",
            "() => $runtime.check_leaks()",
        )
    }
}

#[cfg(test)]
mod tests {
    use super::{Crossing, Writer, number_slots};

    #[test]
    fn options_name_their_parts() {
        assert_eq!(Crossing::from_option("s0"), Crossing::default());
        assert_eq!(Crossing::from_option("anything"), Crossing::default());
        let s3 = Crossing::from_option("s3");
        assert!(s3.views && s3.area && s3.writer == Writer::Loop);
        let s3b = Crossing::from_option("s3b");
        assert!(s3b.views && s3b.area && s3b.writer == Writer::LoopBounded);
        let a2 = Crossing::from_option("a2");
        assert!(!a2.views && a2.area && a2.writer == Writer::Encode);
    }

    #[test]
    fn each_mark_gets_one_number_for_both_its_places() {
        let mut next = 3;
        let js = number_slots(
            "const $a0 = $lendStr(a, %slot:$a0%); const $a1 = $lendStr(b, %slot:$a1%); $endStr(%slot:$a0%, $a0); $endStr(%slot:$a1%, $a1);",
            &mut next,
        );
        assert_eq!(
            js,
            "const $a0 = $lendStr(a, 3); const $a1 = $lendStr(b, 4); $endStr(3, $a0); $endStr(4, $a1);"
        );
        assert_eq!(next, 5);
    }
}
