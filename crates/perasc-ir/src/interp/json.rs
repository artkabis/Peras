//! The reader of JSON in owned modules (decision 0067, j1w, prototype), as
//! the runtime's `json_*` functions read: the same bytes stepped over, the
//! same messages, so that the differential test compares the module with
//! this.

use super::{Machine, Trap, Value};
use crate::RuntimeFn as F;

/// A read: what the runtime keeps in its cursor.
#[derive(Debug, Default, Clone)]
pub(super) struct Cursor {
    text: Vec<u8>,
    at: usize,
    pieces: Vec<u8>,
    failed: bool,
    /// 1 when a value is not as its type says, 2 when the text is not JSON.
    kind: u8,
    message: Option<Vec<u8>>,
    path: Option<Vec<u8>>,
    name: (usize, usize),
    after_name: usize,
}

const fn blank(b: u8) -> bool {
    matches!(b, b' ' | b'\t' | b'\n' | b'\r')
}

impl Cursor {
    fn byte(&self) -> Option<u8> {
        self.text.get(self.at).copied()
    }

    fn ws(&mut self) {
        while self.byte().is_some_and(blank) {
            self.at += 1;
        }
    }

    fn bad_text(&mut self) -> bool {
        if !self.failed {
            self.failed = true;
            self.kind = 2;
        }
        false
    }

    fn piece(&self, at: usize, n: usize) -> &[u8] {
        self.pieces.get(at..at + n).unwrap_or_default()
    }

    /// The end of the number at the cursor, or none.
    fn num_end(&self) -> Option<usize> {
        let t = &self.text;
        let digit = |p: usize| t.get(p).is_some_and(u8::is_ascii_digit);
        let mut p = self.at;
        if t.get(p) == Some(&b'-') {
            p += 1;
        }
        match t.get(p) {
            Some(b'0') => p += 1,
            Some(b) if b.is_ascii_digit() => {
                while digit(p) {
                    p += 1;
                }
            }
            _ => return None,
        }
        if t.get(p) == Some(&b'.') {
            p += 1;
            if !digit(p) {
                return None;
            }
            while digit(p) {
                p += 1;
            }
        }
        if t.get(p).is_some_and(|b| b | 32 == b'e') {
            p += 1;
            if matches!(t.get(p), Some(b'+' | b'-')) {
                p += 1;
            }
            if !digit(p) {
                return None;
            }
            while digit(p) {
                p += 1;
            }
        }
        Some(p)
    }

    fn number(&self, end: usize) -> f64 {
        crate::text::parse_decimal(self.text.get(self.at..end).unwrap_or_default())
            .unwrap_or(f64::NAN)
    }

    fn skip_str(&mut self) -> bool {
        let mut at = self.at + 1;
        while let Some(&b) = self.text.get(at) {
            if b == b'"' {
                self.at = at + 1;
                return true;
            }
            if b < 32 {
                break;
            }
            if b == b'\\' {
                at += 1;
                match self.text.get(at) {
                    Some(b'u') => {
                        let hex = self.text.get(at + 1..at + 5);
                        if !hex.is_some_and(|h| h.iter().all(u8::is_ascii_hexdigit)) {
                            break;
                        }
                        at += 5;
                        continue;
                    }
                    Some(b'"' | b'\\' | b'/' | b'b' | b'f' | b'n' | b'r' | b't') => {}
                    _ => break,
                }
            }
            at += 1;
        }
        self.at = at;
        self.bad_text()
    }

    fn word(&self, word: &[u8]) -> bool {
        self.text.get(self.at..self.at + word.len()) == Some(word)
    }

    fn skip(&mut self, depth: u32) -> bool {
        self.ws();
        if depth > 512 {
            return self.bad_text();
        }
        match self.byte() {
            Some(b'"') => return self.skip_str(),
            Some(open @ (b'{' | b'[')) => {
                let close = open + 2;
                self.at += 1;
                self.ws();
                if self.byte() == Some(close) {
                    self.at += 1;
                    return true;
                }
                loop {
                    if open == b'{' {
                        self.ws();
                        if self.byte() != Some(b'"') {
                            return self.bad_text();
                        }
                        if !self.skip_str() {
                            return false;
                        }
                        self.ws();
                        if self.byte() != Some(b':') {
                            return self.bad_text();
                        }
                        self.at += 1;
                    }
                    if !self.skip(depth + 1) {
                        return false;
                    }
                    self.ws();
                    if self.byte() == Some(b',') {
                        self.at += 1;
                        continue;
                    }
                    if self.byte() != Some(close) {
                        return self.bad_text();
                    }
                    self.at += 1;
                    return true;
                }
            }
            _ => {}
        }
        if self.word(b"true") || self.word(b"null") {
            self.at += 4;
            return true;
        }
        if self.word(b"false") {
            self.at += 5;
            return true;
        }
        if let Some(end) = self.num_end() {
            self.at = end;
            return true;
        }
        self.bad_text()
    }

    fn name(&mut self) -> bool {
        if self.failed {
            return false;
        }
        self.ws();
        if self.byte() != Some(b'"') {
            return false;
        }
        let save = self.at;
        if !self.skip_str() {
            return false;
        }
        self.name = (save + 1, self.at - save - 2);
        self.after_name = self.at;
        self.at = save;
        true
    }

    fn expected(&mut self, what: &[u8]) {
        if self.failed {
            return;
        }
        self.ws();
        let start = self.at;
        if !self.skip(0) {
            return;
        }
        let found = self.text.get(start..self.at).unwrap_or_default().to_vec();
        let mut msg = self.piece(0, 9).to_vec();
        msg.extend_from_slice(what);
        msg.extend_from_slice(self.piece(9, 8));
        if found.len() > 40 {
            msg.extend_from_slice(found.get(..37).unwrap_or_default());
            msg.extend_from_slice(self.piece(55, 3));
        } else {
            msg.extend_from_slice(&found);
        }
        self.at = start;
        self.failed = true;
        self.kind = 1;
        self.message = Some(msg);
    }

    fn numeric(&mut self, what: &[u8], range: Option<(f64, f64)>) -> f64 {
        if self.failed {
            return 0.0;
        }
        self.ws();
        if self.byte().is_some_and(|b| b == b'-' || b.is_ascii_digit()) {
            let Some(end) = self.num_end() else {
                self.bad_text();
                return 0.0;
            };
            let x = self.number(end);
            let fits = range.is_none_or(|(lo, hi)| x.trunc() == x && x >= lo && x <= hi);
            if fits {
                self.at = end;
                return if range.is_some() { x + 0.0 } else { x };
            }
        }
        self.expected(what);
        0.0
    }

    fn string(&mut self, what: &[u8]) -> Vec<u8> {
        if self.failed {
            return Vec::new();
        }
        self.ws();
        if self.byte() != Some(b'"') {
            self.expected(what);
            return Vec::new();
        }
        let save = self.at;
        if !self.skip_str() {
            return Vec::new();
        }
        let raw = self.text.get(save + 1..self.at - 1).unwrap_or_default();
        let mut out = Vec::with_capacity(raw.len());
        let mut p = 0;
        let hex4 = |p: usize| -> u32 {
            raw.get(p..p + 4)
                .and_then(|h| std::str::from_utf8(h).ok())
                .and_then(|h| u32::from_str_radix(h, 16).ok())
                .unwrap_or(0)
        };
        while let Some(&b) = raw.get(p) {
            if b != b'\\' {
                out.push(b);
                p += 1;
                continue;
            }
            let e = raw.get(p + 1).copied().unwrap_or(0);
            p += 2;
            if e == b'u' {
                let mut cp = hex4(p);
                p += 4;
                if cp & 0xFC00 == 0xD800 {
                    let lo = if raw.get(p..p + 2) == Some(b"\\u") {
                        hex4(p + 2)
                    } else {
                        u32::MAX
                    };
                    if lo & 0xFC00 == 0xDC00 {
                        cp = 0x10000 + (((cp & 0x3FF) << 10) | (lo & 0x3FF));
                        p += 6;
                    } else {
                        cp = 0xFFFD;
                    }
                }
                if cp & 0xFC00 == 0xDC00 {
                    cp = 0xFFFD;
                }
                let c = char::from_u32(cp).unwrap_or('\u{FFFD}');
                let mut buf = [0; 4];
                out.extend_from_slice(c.encode_utf8(&mut buf).as_bytes());
                continue;
            }
            out.push(match e {
                b'b' => 8,
                b'f' => 12,
                b'n' => 10,
                b'r' => 13,
                b't' => 9,
                other => other,
            });
        }
        out
    }

    /// `ch` next, eaten if it is.
    fn eat(&mut self, ch: i32) -> bool {
        let ate = !self.failed && {
            self.ws();
            self.byte().map(i32::from) == Some(ch)
        };
        if ate {
            self.at += 1;
        }
        ate
    }

    /// A key and its colon.
    fn key(&mut self) -> bool {
        if !self.name() {
            return self.bad_text();
        }
        self.at = self.after_name;
        self.ws();
        if self.byte() == Some(b':') {
            self.at += 1;
            true
        } else {
            self.bad_text()
        }
    }

    /// A key and its colon, and which of `names` it is, from `hint` on:
    /// its index, -1 for none, -2 once the read failed (L1).
    fn field(&mut self, names: &[u8], hint: i32) -> i32 {
        if !self.key() {
            return -2;
        }
        let (at, n) = self.name;
        let key = self.text.get(at..at + n).unwrap_or_default();
        let mut all = Vec::new();
        let mut i = 0;
        while let Some(&len) = names.get(i) {
            let len = usize::from(len);
            all.push(names.get(i + 1..i + 1 + len).unwrap_or_default());
            i += 1 + len;
        }
        let from = usize::try_from(hint).unwrap_or(0).min(all.len());
        (from..all.len())
            .chain(0..from)
            .find(|&k| all.get(k) == Some(&key))
            .and_then(|k| i32::try_from(k).ok())
            .unwrap_or(-1)
    }

    /// After a member or an element: 0 for a `,`, 1 for `close`, 2 when the
    /// read failed or neither follows, `what` then expected (L3).
    fn next(&mut self, close: i32, what: &[u8]) -> i32 {
        if self.failed {
            return 2;
        }
        if self.eat(i32::from(b',')) {
            return 0;
        }
        if self.eat(close) {
            return 1;
        }
        self.expected(what);
        2
    }

    /// The field `name` is missing.
    fn missing(&mut self, name: Vec<u8>) {
        if self.failed {
            return;
        }
        let mut msg = self.piece(0, 9).to_vec();
        msg.extend_from_slice(self.piece(58, 7));
        msg.extend_from_slice(self.piece(9, 8));
        msg.extend_from_slice(self.piece(48, 7));
        self.failed = true;
        self.kind = 1;
        self.message = Some(msg);
        self.path = Some(name);
    }

    fn boolean(&mut self, what: &[u8]) -> bool {
        if self.failed {
            return false;
        }
        self.ws();
        if self.word(b"true") {
            self.at += 4;
            true
        } else if self.word(b"false") {
            self.at += 5;
            false
        } else {
            self.expected(what);
            false
        }
    }

    /// `null` next, eaten if it is; true once failed.
    fn null(&mut self) -> bool {
        if self.failed {
            return true;
        }
        self.ws();
        let null = self.word(b"null");
        if null {
            self.at += 4;
        }
        null
    }

    /// Nothing but blanks after the value.
    fn end(&mut self) {
        if !self.failed {
            self.ws();
            if self.at != self.text.len() {
                self.bad_text();
            }
        }
    }

    /// Puts `head` before the path, with a dot before a key: `items[1].id`.
    fn prepend(&mut self, mut head: Vec<u8>) {
        if self.kind != 1 {
            return;
        }
        if let Some(old) = self.path.take() {
            if old.first().is_some_and(|&b| b != b'[') {
                head.push(b'.');
            }
            head.extend_from_slice(&old);
        }
        self.path = Some(head);
    }

    fn error(&mut self) -> Vec<u8> {
        let message = self.message.take();
        let path = self.path.take();
        self.at = 0;
        self.failed = false;
        self.kind = 0;
        let mut ok = self.skip(0);
        if ok {
            self.ws();
            ok = self.at == self.text.len();
        }
        match message {
            Some(msg) if ok => {
                let mut out = match path {
                    Some(p) if !p.is_empty() => p,
                    _ => self.piece(19, 9).to_vec(),
                };
                out.extend_from_slice(self.piece(17, 2));
                out.extend_from_slice(&msg);
                out
            }
            _ => {
                let mut out = self.piece(28, 20).to_vec();
                if self.at >= self.text.len() {
                    out.extend_from_slice(self.piece(65, 14));
                } else {
                    out.extend_from_slice(self.piece(79, 24));
                    out.extend_from_slice(self.at.to_string().as_bytes());
                }
                out
            }
        }
    }
}

impl Machine<'_> {
    /// A `json_*` function of the runtime, or else one of the arrays'.
    pub(super) fn json_runtime(&mut self, f: F, operands: &[Value]) -> Result<Option<Value>, Trap> {
        let operand = |i: usize| operands.get(i).copied().ok_or(Trap::Unreachable);
        if f == F::JsonQuote {
            let s = self.bytes(operand(1)?)?;
            let quoted = quote(&s);
            self.elements(operand(0)?)?
                .extend(quoted.into_iter().map(|b| Value::I32(i32::from(b))));
            return Ok(Some(Value::Void));
        }
        if f == F::JsonOpen {
            let text = self.bytes(operand(0)?)?;
            let pieces = self.bytes(operand(1)?)?;
            let cursor = self.string(&[0; 64]);
            let Value::Handle(id) = cursor else {
                return Err(Trap::Unreachable);
            };
            self.json.insert(
                id,
                Cursor {
                    text,
                    pieces,
                    ..Cursor::default()
                },
            );
            return Ok(Some(cursor));
        }
        if !matches!(
            f,
            F::JsonEat
                | F::JsonName
                | F::JsonTake
                | F::JsonKey
                | F::JsonKeyIs
                | F::JsonExpected
                | F::JsonMissing
                | F::JsonFloat
                | F::JsonInt
                | F::JsonBool
                | F::JsonNull
                | F::JsonStr
                | F::JsonSkip
                | F::JsonFailed
                | F::JsonPathKey
                | F::JsonPathIndex
                | F::JsonEnd
                | F::JsonError
                | F::JsonField
                | F::JsonNext
        ) {
            return self.array_runtime(f, operands);
        }
        let Value::Handle(id) = operand(0)? else {
            return Err(Trap::Unreachable);
        };
        // The string operand, when the function takes one: the third of
        // `JsonNext`, the second of the others.
        let at = if f == F::JsonNext { 2 } else { 1 };
        let text1 = match operands.get(at) {
            Some(v @ Value::Handle(_)) => self.bytes(*v)?,
            _ => Vec::new(),
        };
        let mut c = self.json.remove(&id).ok_or(Trap::Unreachable)?;
        let value = self.json_step(&mut c, f, operands, text1);
        self.json.insert(id, c);
        value.map(Some)
    }

    /// A `json_*` function on its cursor, `text1` its string operand.
    fn json_step(
        &mut self,
        c: &mut Cursor,
        f: F,
        operands: &[Value],
        text1: Vec<u8>,
    ) -> Result<Value, Trap> {
        let operand = |i: usize| operands.get(i).copied().ok_or(Trap::Unreachable);
        Ok(match f {
            F::JsonEat => {
                let Value::I32(ch) = operand(1)? else {
                    return Err(Trap::Unreachable);
                };
                Value::Bool(c.eat(ch))
            }
            F::JsonName => Value::Bool(c.name()),
            F::JsonTake => {
                if !c.failed {
                    c.at = c.after_name;
                }
                Value::Void
            }
            F::JsonKey => Value::Bool(c.key()),
            F::JsonField => {
                let Value::I32(hint) = operand(2)? else {
                    return Err(Trap::Unreachable);
                };
                Value::I32(c.field(&text1, hint))
            }
            F::JsonNext => {
                let Value::I32(close) = operand(1)? else {
                    return Err(Trap::Unreachable);
                };
                Value::I32(c.next(close, &text1))
            }
            F::JsonKeyIs => {
                let (at, n) = c.name;
                Value::Bool(c.text.get(at..at + n) == Some(text1.as_slice()))
            }
            F::JsonExpected => {
                c.expected(&text1);
                Value::Void
            }
            F::JsonMissing => {
                c.missing(text1);
                Value::Void
            }
            F::JsonFloat => Value::F64(c.numeric(&text1, None)),
            F::JsonInt => {
                let Value::I32(code) = operand(2)? else {
                    return Err(Trap::Unreachable);
                };
                Value::F64(c.numeric(&text1, Some(crate::lower::code_range(code))))
            }
            F::JsonBool => Value::Bool(c.boolean(&text1)),
            F::JsonNull => Value::Bool(c.null()),
            F::JsonStr => {
                let bytes = c.string(&text1);
                self.string(&bytes)
            }
            F::JsonSkip => {
                if !c.failed {
                    c.skip(0);
                }
                Value::Void
            }
            F::JsonFailed => Value::Bool(c.failed),
            F::JsonPathKey => {
                c.prepend(text1);
                Value::Void
            }
            F::JsonPathIndex => {
                let Value::I32(i) = operand(1)? else {
                    return Err(Trap::Unreachable);
                };
                c.prepend(format!("[{i}]").into_bytes());
                Value::Void
            }
            F::JsonEnd => {
                c.end();
                Value::Void
            }
            F::JsonError => {
                let bytes = c.error();
                self.string(&bytes)
            }
            _ => return Err(Trap::Unreachable),
        })
    }
}

/// `s` in quotes, escaped as `JSON.stringify` escapes a string.
fn quote(s: &[u8]) -> Vec<u8> {
    let mut out = vec![b'"'];
    for &b in s {
        match b {
            b'"' | b'\\' => out.extend_from_slice(&[b'\\', b]),
            8 => out.extend_from_slice(b"\\b"),
            12 => out.extend_from_slice(b"\\f"),
            b'\n' => out.extend_from_slice(b"\\n"),
            b'\r' => out.extend_from_slice(b"\\r"),
            b'\t' => out.extend_from_slice(b"\\t"),
            0..32 => out.extend_from_slice(format!("\\u{b:04x}").as_bytes()),
            _ => out.push(b),
        }
    }
    out.push(b'"');
    out
}
