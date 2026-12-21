//! Logging writes a rolling file in `<data-dir>/logs`.

use backend::logging;

#[test]
fn log_file_is_written_in_the_data_dir() {
    let tmp = tempfile::tempdir().unwrap();
    let guard = logging::init(tmp.path()).unwrap();
    tracing::info!("hola desde la prueba");
    drop(guard); // flushes the file writer

    let dir = logging::log_dir(tmp.path());
    let files: Vec<_> = std::fs::read_dir(&dir).unwrap().map(|e| e.unwrap().path()).collect();
    assert_eq!(files.len(), 1, "{files:?}");
    let name = files[0].file_name().unwrap().to_string_lossy().into_owned();
    assert!(name.starts_with("pedidos.") && name.ends_with(".log"), "{name}");
    let content = std::fs::read_to_string(&files[0]).unwrap();
    assert!(content.contains("hola desde la prueba"), "{content}");
}
