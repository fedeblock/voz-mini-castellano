#![allow(dead_code)]
//! Normalización de texto del motor ptts de Gradium (MIT o Apache-2.0), para llamarla desde JavaScript.
mod preprocess;
use preprocess::*;

#[unsafe(no_mangle)]
pub extern "C" fn alloc(n: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; n].into_boxed_slice()) as *mut u8
}

/// Libera `n` bytes de `alloc` o de la salida de `normalize`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn liberar(p: *mut u8, n: usize) {
    drop(unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(p, n)) });
}

/// Entrada: UTF-8 en p..p+n (de `alloc`, que se libera aquí). Salida: puntero a [longitud u32][UTF-8].
#[unsafe(no_mangle)]
pub unsafe extern "C" fn normalize(p: *mut u8, n: usize) -> *mut u8 {
    let entrada = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(p, n)) };
    let r = normalize_text(&String::from_utf8_lossy(&entrada), Lang::Es, Rules::DEFAULT);
    let mut salida = (r.len() as u32).to_le_bytes().to_vec();
    salida.extend(r.as_bytes());
    Box::into_raw(salida.into_boxed_slice()) as *mut u8
}

#[derive(Debug)]
pub enum Error {
    InvalidArgument(String),
}
impl Error {
    fn invalid_argument(s: impl Into<String>) -> Self {
        Error::InvalidArgument(s.into())
    }
}
impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let Error::InvalidArgument(s) = self;
        f.write_str(s)
    }
}
pub type Result<T> = std::result::Result<T, Error>;
