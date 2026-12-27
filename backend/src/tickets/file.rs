//! Writing a PDF where the user chose.

use std::fs::{self, File};
use std::io::{self, ErrorKind, Write};
use std::path::Path;

use crate::backup::copy::sync_folder;
use crate::backup::names::PARTIAL_SUFFIX;

const ENDING: &str = ".pdf";

#[derive(Debug, thiserror::Error)]
pub enum FileError {
    #[error("the path must be absolute and name a file")]
    InvalidPath,
    #[error("the PDF could not be written: {0}")]
    NotWritten(#[from] io::Error),
}

/// Gives the name of the file, which ends in `.pdf` whatever was typed.
///
/// It is written next to its final place and renamed when it is complete, so
/// one that is replaced stays as it was if anything fails.
pub fn save(path: &str, pdf: &[u8]) -> Result<String, FileError> {
    let (folder, name) = split(Path::new(path))?;
    let name = with_ending(folder, name)?;
    let partial = folder.join(format!("{name}{PARTIAL_SUFFIX}"));
    let written = write(&partial, pdf).and_then(|()| fs::rename(&partial, folder.join(&name)));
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
fn with_ending(folder: &Path, name: &str) -> io::Result<String> {
    if name.to_lowercase().ends_with(ENDING) {
        return Ok(name.to_owned());
    }
    let name = format!("{name}{ENDING}");
    if folder.join(&name).try_exists()? {
        return Err(ErrorKind::AlreadyExists.into());
    }
    Ok(name)
}

/// Waits until the drive has it.
fn write(path: &Path, pdf: &[u8]) -> io::Result<()> {
    let mut file = File::create(path)?;
    file.write_all(pdf)?;
    file.sync_all()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A folder with the PDF *carla.pdf* that says `old`.
    struct Folder(tempfile::TempDir);

    impl Folder {
        fn new() -> Self {
            let folder = Self(tempfile::tempdir().unwrap());
            fs::write(folder.0.path().join("carla.pdf"), "old").unwrap();
            folder
        }

        fn save(&self, name: &str) -> Result<String, FileError> {
            save(self.0.path().join(name).to_str().unwrap(), b"new")
        }

        /// Every file and what it says, sorted.
        fn files(&self) -> Vec<(String, String)> {
            let mut files: Vec<_> = fs::read_dir(self.0.path())
                .unwrap()
                .map(|entry| entry.unwrap())
                .map(|entry| (entry.file_name().into_string().unwrap(), fs::read_to_string(entry.path()).unwrap_or_default()))
                .collect();
            files.sort();
            files
        }
    }

    fn files(files: &[(&str, &str)]) -> Vec<(String, String)> {
        files.iter().map(|(name, text)| (name.to_string(), text.to_string())).collect()
    }

    #[test]
    fn a_new_file_is_written_and_an_old_one_replaced() {
        let folder = Folder::new();
        assert_eq!(folder.save("Ñata N12.pdf").unwrap(), "Ñata N12.pdf");
        assert_eq!(folder.files(), files(&[("carla.pdf", "old"), ("Ñata N12.pdf", "new")]));
        assert_eq!(folder.save("carla.pdf").unwrap(), "carla.pdf");
        assert_eq!(folder.files(), files(&[("carla.pdf", "new"), ("Ñata N12.pdf", "new")]));
    }

    #[test]
    fn the_ending_is_added_unless_it_is_there() {
        for (typed, name) in [("luz", "luz.pdf"), ("luz.txt", "luz.txt.pdf"), ("LUZ.PDF", "LUZ.PDF"), ("n. 12", "n. 12.pdf")] {
            let folder = Folder::new();
            assert_eq!(folder.save(typed).unwrap(), name);
            assert!(folder.files().contains(&(name.into(), "new".into())));
            assert_eq!(folder.files().len(), 2, "nothing else is left");
        }
    }

    #[test]
    fn a_name_that_is_taken_with_its_ending_is_refused() {
        let folder = Folder::new();
        assert!(matches!(folder.save("carla"), Err(FileError::NotWritten(_))));
        assert_eq!(folder.files(), files(&[("carla.pdf", "old")]));
    }

    #[test]
    fn a_failure_leaves_nothing_behind() {
        let folder = Folder::new();
        assert!(matches!(folder.save("missing/luz.pdf"), Err(FileError::NotWritten(_))));
        fs::create_dir(folder.0.path().join("busy.pdf")).unwrap();
        fs::write(folder.0.path().join("busy.pdf").join("x"), "").unwrap();
        assert!(matches!(folder.save("busy.pdf"), Err(FileError::NotWritten(_))), "it can't take its place");
        assert_eq!(folder.files(), files(&[("busy.pdf", ""), ("carla.pdf", "old")]));
    }

    #[cfg(unix)]
    #[test]
    fn a_folder_without_permission_to_write_is_refused() {
        use std::os::unix::fs::PermissionsExt;
        let folder = Folder::new();
        let allow = |mode| fs::set_permissions(folder.0.path(), fs::Permissions::from_mode(mode)).unwrap();
        allow(0o555);
        let refused = folder.save("carla.pdf");
        allow(0o755);
        assert!(matches!(refused, Err(FileError::NotWritten(_))));
        assert_eq!(folder.files(), files(&[("carla.pdf", "old")]));
    }

    #[test]
    fn a_path_has_to_be_absolute_and_name_a_file() {
        for path in ["", "luz.pdf", "./luz.pdf", "../luz.pdf", "/", "/tmp/.."] {
            assert!(matches!(save(path, b"new"), Err(FileError::InvalidPath)), "{path:?}");
        }
    }
}
