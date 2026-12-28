//! How the glue gives a borrowed string to a module, decision 0065's s3b:
//! the views of the memory kept until it grows, a block kept for each
//! borrowed parameter's place, and a string of at most 24 units written by
//! a loop while it is ASCII, `encodeInto` beyond. The helpers themselves are
//! in the glue's heap helpers (`HEAP_HELPERS`); here, what a wrapper writes.
//! The options measured and not chosen, s1 to s3 and their parts, are in
//! git and in the decision's figures.

/// The argument a borrowed string parameter becomes, and what follows the
/// call: the slot is a mark numbered once the wrapper is written
/// ([`number_slots`]).
pub(crate) fn lend(text: &str, buffer: &str) -> (String, String) {
    let slot = format!("%slot:{buffer}%");
    (
        format!("const {buffer} = $lendStr({text}, {slot});"),
        format!("$endStr({slot}, {buffer});"),
    )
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

/// `__perasHeap`'s counts: the blocks kept for borrowed strings released
/// first when the module has any, so that they are not counted as leaks.
/// With `stops`, what a stopped call left is given back first too (F319).
pub(crate) const fn heap_counts(areas: bool, stops: bool) -> (&'static str, &'static str) {
    if stops {
        (
            "() => ($settle(), $runtime.live_count())",
            "() => ($settle(), $runtime.check_leaks())",
        )
    } else if areas {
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
    use super::{heap_counts, lend, number_slots};

    #[test]
    fn a_borrowed_string_is_lent_and_given_back() {
        let (pre, post) = lend("s", "$a0");
        assert_eq!(pre, "const $a0 = $lendStr(s, %slot:$a0%);");
        assert_eq!(post, "$endStr(%slot:$a0%, $a0);");
    }

    #[test]
    fn the_areas_are_released_only_where_there_are_some() {
        assert!(heap_counts(true, false).0.contains("$freeAreas"));
        assert!(!heap_counts(false, false).0.contains("$freeAreas"));
        assert!(heap_counts(true, true).0.contains("$settle"));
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
