//! Fitting a text in a column.

/// The lines of `text` in a column of `width` characters. It breaks between
/// words, and only splits a word that is longer than the column.
pub fn wrap(text: &str, width: usize) -> Vec<String> {
    let mut lines = vec![String::new()];
    for word in text.split(' ') {
        make_room(&mut lines, word.chars().count(), width);
        push_letters(&mut lines, word, width);
    }
    lines.iter().map(|line| line.trim_end().to_owned()).collect()
}

/// Goes on to the next line, or adds the space before a word of `letters`.
fn make_room(lines: &mut Vec<String>, letters: usize, width: usize) {
    let line = lines.last_mut().expect("there is always a line");
    let used = line.chars().count();
    let fits = used + 1 + letters <= width;
    let is_split = letters > width && used + 1 < width;
    match used {
        0 => {}
        _ if fits || is_split => line.push(' '),
        _ => lines.push(String::new()),
    }
}

fn push_letters(lines: &mut Vec<String>, word: &str, width: usize) {
    for letter in word.chars() {
        if lines.last().is_some_and(|line| line.chars().count() == width) {
            lines.push(String::new());
        }
        lines.last_mut().expect("there is always a line").push(letter);
    }
}

#[cfg(test)]
mod tests {
    use super::wrap;

    #[test]
    fn a_text_that_fits_stays_as_it_is() {
        assert_eq!(wrap("Tel. 2  241 5566", 16), ["Tel. 2  241 5566"]);
        assert_eq!(wrap("", 5), [""]);
    }

    #[test]
    fn it_breaks_between_words() {
        assert_eq!(wrap("sin cebolla ni ají", 11), ["sin cebolla", "ni ají"]);
        assert_eq!(wrap("uno  dos", 4), ["uno", "dos"]);
        assert_eq!(wrap("cuatro    dos", 6), ["cuatro", "dos"]);
    }

    #[test]
    fn a_word_longer_than_the_column_is_split_without_losing_a_letter() {
        assert_eq!(wrap("abcdefgh", 3), ["abc", "def", "gh"]);
        assert_eq!(wrap("de abcdefgh ij", 6), ["de abc", "defgh", "ij"]);
        assert_eq!(wrap("cinco abcdefgh", 6), ["cinco", "abcdef", "gh"], "no room to start it");
    }
}
