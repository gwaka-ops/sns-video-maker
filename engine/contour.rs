// Compiled inside jbonsai's speech module, before vocoder synthesis.
impl SpeechGenerator {
    /// Adjust voiced log pitch, accent range and the phrase-final contour in semitones.
    pub fn shape(&mut self, pitch: f64, emphasis: f64, ending: f64) {
        // Work in log Hz and skip unvoiced frames so consonants stay unvoiced.
        let voiced = |v: &&Vec<f64>| v[0] > 0.0;
        let count = self.lf0.iter().filter(voiced).count();
        if count == 0 { return; }
        let center = self.lf0.iter().filter(voiced).map(|v| v[0]).sum::<f64>() / count as f64;
        let first = self.lf0.iter().position(|v| v[0] > 0.0).unwrap();
        let last = self.lf0.iter().rposition(|v| v[0] > 0.0).unwrap();
        let span = (last-first).max(1) as f64;
        let semitone = std::f64::consts::LN_2 / 12.0;
        for (i, frame) in self.lf0.iter_mut().enumerate() {
            if frame[0] <= 0.0 { continue; }
            let t = (i-first) as f64 / span;
            // Restrict the final rise/fall to at most 180 ms (5 ms per frame).
            let tail = (1.0 - (last-i) as f64 / (span*0.35).min(36.0)).max(0.0);
            let curve = 0.8*(0.5-t) + ending*tail*tail;
            let deviation = (frame[0]-center)*emphasis;
            frame[0] = (center + deviation + semitone*(pitch+curve*emphasis))
                .clamp(60_f64.ln(), 550_f64.ln());
        }
    }
}
