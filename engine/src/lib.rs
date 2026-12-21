// Single Web Worker, one synthesizer per WebAssembly instance.
use jbonsai::{model::{load_htsvoice_from_bytes, VoiceSet}, Condition, Engine};
use jpreprocess::{kind::JPreprocessDictionaryKind, JPreprocess, SystemDictionaryConfig};
use jpreprocess_core::pronunciation::Pronunciation;
use std::{cell::RefCell, sync::Arc};

type Reader = Box<dyn Fn(&str, f64, f64, f64, f64) -> Option<Vec<f64>>>;
thread_local! {
    static READING: RefCell<String> = RefCell::new(String::new());
    static INPUT: RefCell<Vec<u8>> = RefCell::new(Vec::new());
    static OUTPUT: RefCell<Vec<f32>> = RefCell::new(Vec::new());
    static READER: RefCell<Option<Reader>> = RefCell::new(None);
}

#[no_mangle]
pub extern "C" fn input(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|v| {
        v.resize(len, 0);
        v.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn init() {
    let dict = SystemDictionaryConfig::Bundled(JPreprocessDictionaryKind::NaistJdic)
        .load().unwrap();
    let processor = JPreprocess::with_dictionaries(dict, None);
    let voice = INPUT.with_borrow(|bytes| load_htsvoice_from_bytes(bytes).unwrap());
    let voices = VoiceSet::new(vec![Arc::new(voice)]).unwrap();
    READER.with_borrow_mut(|reader| {
        *reader = Some(Box::new(move |text, speed, pitch, emphasis, ending| {
            // Custom lexemes are sent as US + accent:kana + US. Keep ordinary
            // Japanese in context so the morphological parser resolves particles.
            let mut sentence = jpreprocess::NJD { nodes: Vec::new() };
            for (i, part) in text.split('\x1f').enumerate() {
                if part.trim().is_empty() { continue; }
                if i % 2 == 0 {
                    sentence.nodes.extend(processor.text_to_njd(part).ok()?.nodes);
                } else {
                    let (position, kana) = part.split_once(':')?;
                    let accent = position.parse::<usize>().ok()?;
                    let pron = Pronunciation::parse(kana, accent).ok()?;
                    if accent > pron.mora_size() || pron.mora_size()==0 { return None; }
                    let mut node = jpreprocess::NJD::from_strings(vec![
                        "語,名詞,一般,*,*,*,*,語,ゴ,ゴ,1/1,*,0".into()
                    ]).nodes.pop()?;
                    node.replace_string(kana);
                    node.set_read(kana);
                    node.set_pron(pron);
                    node.set_chain_flag(false);
                    sentence.nodes.push(node);
                }
            }
            sentence.preprocess();
            if sentence.nodes.is_empty() { return None; }
            READING.with_borrow_mut(|reading| {
                reading.clear();
                for node in &sentence.nodes {
                    if !reading.is_empty() && node.get_chain_flag()==Some(false) {
                        reading.push(' ');
                    }
                    reading.push_str(&node.get_pron().to_string());
                }
            });
            let labels: Vec<String> = jpreprocess_jpcommon::njdnodes_to_features(&sentence.nodes)
                .into_iter().map(|label| label.to_string()).collect();
            let mut condition = Condition::default();
            condition.load_model(&voices).ok()?;
            condition.set_speed(speed);
            let engine = Engine::new(voices.clone(), condition);
            let mut generator = engine.generator(labels).ok()?;
            generator.shape(pitch, emphasis, ending);
            Some(generator.generate_all())
        }));
    });
}

#[no_mangle]
pub extern "C" fn speak(speed: f64, pitch: f64, emphasis: f64, ending: f64) -> usize {
    let samples = INPUT.with_borrow(|bytes| {
        READER.with_borrow(|reader| reader.as_ref()?(std::str::from_utf8(bytes).ok()?, speed, pitch, emphasis, ending))
    });
    OUTPUT.with_borrow_mut(|out| {
        out.clear();
        if let Some(wave) = samples {
            out.extend(wave.into_iter().map(|x| x as f32));
        }
        out.len()
    })
}

#[no_mangle]
pub extern "C" fn output() -> *const f32 {
    OUTPUT.with_borrow(|out| out.as_ptr())
}

#[no_mangle]
pub extern "C" fn reading_ptr() -> *const u8 {
    READING.with_borrow(|v| v.as_ptr())
}

#[no_mangle]
pub extern "C" fn reading_len() -> usize {
    READING.with_borrow(|v| v.len())
}
