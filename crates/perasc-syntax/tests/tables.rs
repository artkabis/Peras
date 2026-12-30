//! The tables of what is known of expressions, against the hash tables they
//! replaced (finding F471).

use std::collections::{HashMap, HashSet};

use perasc_diag::Span;
use perasc_syntax::ast::{Ast, ExprId, ExprKind, Marks, Table};

/// Two hundred expressions, and which of them each turn draws.
fn drawn(turns: usize) -> (Vec<ExprId>, Vec<ExprId>) {
    let mut ast = Ast::default();
    let ids: Vec<ExprId> = (0..200)
        .map(|n| ast.alloc(ExprKind::Int(n), Span::new(0, 0)))
        .collect();
    let mut seed = 7_usize;
    let draws = (0..turns)
        .map(|_| {
            seed = (seed * 1_103 + 12_345) % 65_521;
            ids[seed % ids.len()]
        })
        .collect();
    (ids, draws)
}

#[test]
fn a_table_holds_what_a_hash_table_does() {
    let (ids, draws) = drawn(500);
    let (mut table, mut map) = (Table::default(), HashMap::new());
    assert!(table.is_empty());
    for (turn, id) in draws.into_iter().enumerate() {
        if turn % 3 == 0 {
            *table.or_default(id) += turn;
            *map.entry(id).or_default() += turn;
        } else {
            table.insert(id, turn);
            map.insert(id, turn);
        }
    }
    for id in &ids {
        assert_eq!(table.get(id), map.get(id));
        assert_eq!(table.contains_key(id), map.contains_key(id));
    }
    assert_eq!(table.iter().count(), map.len());
    assert!(table.iter().all(|(id, value)| map.get(id) == Some(value)));
    let doubled = table.map(|_, value| value * 2);
    assert!(
        ids.iter()
            .all(|id| doubled.get(id).copied() == map.get(id).map(|v| v * 2))
    );
}

#[test]
fn marks_hold_what_a_hash_set_does() {
    let (ids, draws) = drawn(300);
    let (mut marks, mut set) = (Marks::default(), HashSet::new());
    for (turn, id) in draws.into_iter().enumerate() {
        if turn % 4 == 0 {
            marks.remove(&id);
            set.remove(&id);
        } else {
            assert_eq!(marks.insert(id), set.insert(id));
        }
    }
    assert!(ids.iter().all(|id| marks.contains(id) == set.contains(id)));
    assert_eq!(marks.iter().collect::<HashSet<_>>(), set);
    let mut more = Marks::default();
    more.extend(marks.iter());
    assert_eq!(more.iter().count(), set.len());
}
