//! The order that a manager gives to a list by dragging.

/// `ids` with `id` just before `before`, or last.
pub fn moved(mut ids: Vec<i64>, id: i64, before: Option<i64>) -> Result<Vec<i64>, String> {
    if before == Some(id) {
        return Ok(ids);
    }
    ids.retain(|other| *other != id);
    let place = place_of(&ids, before)?;
    ids.insert(place, id);
    Ok(ids)
}

fn place_of(ids: &[i64], before: Option<i64>) -> Result<usize, String> {
    let Some(before) = before else { return Ok(ids.len()) };
    ids.iter()
        .position(|other| *other == before)
        .ok_or_else(|| "beforeId is not in the same list".into())
}
