//! Writing a file where the user chose.

use std::fs::{self, File};
use std::io::{self, ErrorKind, Write};
use std::path::Path;

use crate::backup::copy::sync_folder;
use crate::backup::names::PARTIAL_SUFFIX;

#[derive(Debug, thiserror::Error)]
pub enum FileError {
    #[error("the path must be absolute and name a file")]
    InvalidPath,
    #[error("the file could not be written: {0}")]
    NotWritten(#[from] io::Error),
}

/// Gives the name of the file, which has its `ending` whatever was typed.
///
/// It is written next to its final place and renamed when it is complete, so
/// one that is replaced stays as it was if anything fails.
pub fn save(path: &str, ending: &str, bytes: &[u8]) -> Result<String, FileError> {
    let (folder, name) = split(Path::new(path))?;
    let name = with_ending(folder, name, ending)?;
    let partial = folder.join(format!("{name}{PARTIAL_SUFFIX}"));
    let written = write(&partial, bytes).and_then(|()| fs::rename(&partial, folder.join(&name)));
    if let Err(err) = written {
        let _ = fs::remove_file(&partial);
        return Err(err.into());
    }
    sync_folder(folder);
    Ok(name)
}

fn split(path: &Path) -> Result<(&Path, &str), FileError> {
    let name = path.file_name().and_then(|name| name.to_str());
    let parts = path.parent().zip(name).filter(|_| path.is_absolute());
    parts.ok_or(FileError::InvalidPath)
}

/// Refuses a name that is taken once it has its ending: the system only asked
/// whether to replace the name that was typed.
fn with_ending(folder: &Path, name: &str, ending: &str) -> io::Result<String> {
    if name.to_lowercase().ends_with(ending) {
        return Ok(name.to_owned());
    }
    let name = format!("{name}{ending}");
    if folder.join(&name).try_exists()? {
        return Err(ErrorKind::AlreadyExists.into());
    }
    Ok(name)
}

/// Waits until the drive has it.
fn write(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = File::create(path)?;
    file.write_all(bytes)?;
    file.sync_all()
}

#[cfg(test)]
mod tests {
    use super::*;

    const ENDINGS: [&str; 2] = [".pdf", ".xlsx"];

    /// A folder with the file *carla*, with an ending, that says `old`.
    struct Folder {
        folder: tempfile::TempDir,
        ending: &'static str,
    }

    impl Folder {
        fn new(ending: &'static str) -> Self {
            let folder = tempfile::tempdir().unwrap();
            fs::write(folder.path().join(format!("carla{ending}")), "old").unwrap();
            Self { folder, ending }
        }

        fn each() -> impl Iterator<Item = Self> {
            ENDINGS.into_iter().map(Self::new)
        }

        fn save(&self, name: &str) -> Result<String, FileError> {
            save(self.folder.path().join(name).to_str().unwrap(), self.ending, b"new")
        }

        /// With its ending.
        fn named(&self, name: &str) -> String {
            format!("{name}{}", self.ending)
        }

        /// Every file and what it says, sorted.
        fn files(&self) -> Vec<(String, String)> {
            let mut files: Vec<_> = fs::read_dir(self.folder.path())
                .unwrap()
                .map(|entry| entry.unwrap())
                .map(|entry| (entry.file_name().into_string().unwrap(), fs::read_to_string(entry.path()).unwrap_or_default()))
                .collect();
            files.sort();
            files
        }

        /// The same, as they should be.
        fn with(&self, files: &[(&str, &str)]) -> Vec<(String, String)> {
            files.iter().map(|(name, text)| (self.named(name), text.to_string())).collect()
        }
    }

    #[test]
    fn a_new_file_is_written_and_an_old_one_replaced() {
        for folder in Folder::each() {
            assert_eq!(folder.save(&folder.named("Ñata N12")).unwrap(), folder.named("Ñata N12"));
            assert_eq!(folder.files(), folder.with(&[("carla", "old"), ("Ñata N12", "new")]));
            assert_eq!(folder.save(&folder.named("carla")).unwrap(), folder.named("carla"));
            assert_eq!(folder.files(), folder.with(&[("carla", "new"), ("Ñata N12", "new")]));
        }
    }

    /// What is typed, and the name that the file has with that ending.
    fn typed_and_saved(ending: &str) -> [(String, String); 4] {
        let with_it = |typed: &str| (typed.to_owned(), format!("{typed}{ending}"));
        let in_capitals = format!("LUZ{}", ending.to_uppercase());
        [with_it("luz"), with_it("luz.txt"), with_it("n. 12"), (in_capitals.clone(), in_capitals)]
    }

    #[test]
    fn the_ending_is_added_unless_it_is_there() {
        for (ending, (typed, name)) in ENDINGS.into_iter().flat_map(|ending| typed_and_saved(ending).map(|pair| (ending, pair))) {
            let folder = Folder::new(ending);
            assert_eq!(folder.save(&typed).unwrap(), name);
            assert!(folder.files().contains(&(name, "new".into())));
            assert_eq!(folder.files().len(), 2, "nothing else is left");
        }
    }

    #[test]
    fn a_name_that_is_taken_with_its_ending_is_refused() {
        for folder in Folder::each() {
            assert!(matches!(folder.save("carla"), Err(FileError::NotWritten(_))));
            assert_eq!(folder.files(), folder.with(&[("carla", "old")]));
        }
    }

    #[test]
    fn a_failure_leaves_nothing_behind() {
        for folder in Folder::each() {
            assert!(matches!(folder.save(&folder.named("missing/luz")), Err(FileError::NotWritten(_))));
            let busy = folder.folder.path().join(folder.named("busy"));
            fs::create_dir(&busy).unwrap();
            fs::write(busy.join("x"), "").unwrap();
            assert!(matches!(folder.save(&folder.named("busy")), Err(FileError::NotWritten(_))), "it can't take its place");
            assert_eq!(folder.files(), folder.with(&[("busy", ""), ("carla", "old")]));
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_folder_without_permission_to_write_is_refused() {
        use std::os::unix::fs::PermissionsExt;
        let folder = Folder::new(".pdf");
        let allow = |mode| fs::set_permissions(folder.folder.path(), fs::Permissions::from_mode(mode)).unwrap();
        allow(0o555);
        let refused = folder.save("carla.pdf");
        allow(0o755);
        assert!(matches!(refused, Err(FileError::NotWritten(_))));
        assert_eq!(folder.files(), folder.with(&[("carla", "old")]));
    }

    #[test]
    fn a_path_has_to_be_absolute_and_name_a_file() {
        for path in ["", "luz.pdf", "./luz.pdf", "../luz.pdf", "/", "/tmp/.."] {
            assert!(matches!(save(path, ".pdf", b"new"), Err(FileError::InvalidPath)), "{path:?}");
        }
    }
}
