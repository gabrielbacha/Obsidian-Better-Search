// Lemons Search model.
// File search: nucleo-matcher (fzf syntax, smart case) over the file path.
// Full text: blocks split on blank lines; each query word is fuzzy-matched by nucleo against the
// vault's word catalog; a block matches when every query word hits a word in that block; block
// score = sum over query words of (best nucleo score x idf of that term). File rank = best block.
// Output: indices into the stdin file list.
use nucleo_matcher::pattern::{Atom, AtomKind, CaseMatching, Normalization, Pattern};
use nucleo_matcher::{Config, Matcher, Utf32Str};
use std::collections::{HashMap, HashSet};
use std::io::{self, BufRead};
use std::time::Instant;

fn words(s: &str) -> Vec<String> { s.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).map(|w| w.to_lowercase()).collect() }

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let files: Vec<String> = io::stdin().lock().lines().map(|l| l.unwrap()).collect();
    let mut blocks: Vec<(usize, HashSet<u32>)> = Vec::new();
    let mut term_id: HashMap<String, u32> = HashMap::new();
    let mut df: Vec<u32> = Vec::new();
    for (fi, f) in files.iter().enumerate() {
        let text = std::fs::read_to_string(format!("{}/{}", a[1], f)).unwrap_or_default();
        for b in text.split("\n\n") {
            let mut set = HashSet::new();
            for w in words(b) { let n = term_id.len() as u32; let id = *term_id.entry(w).or_insert(n); if id as usize == df.len() { df.push(0); } set.insert(id); }
            for id in &set { df[*id as usize] += 1; }
            if !set.is_empty() { blocks.push((fi, set)); }
        }
    }
    let mut terms = vec![String::new(); term_id.len()];
    for (t, id) in &term_id { terms[*id as usize] = t.clone(); }
    let nb = blocks.len() as f64;
    let queries: Vec<String> = std::fs::read_to_string(&a[2]).unwrap().lines().map(|s| s.to_string()).collect();
    let mut m = Matcher::new(Config::DEFAULT);
    let mut buf = Vec::new();
    for q in &queries {
        let t = Instant::now();
        let pat = Pattern::new(q, CaseMatching::Smart, Normalization::Smart, AtomKind::Fuzzy);
        let mut paths: Vec<(u32, usize)> = files.iter().enumerate().filter_map(|(i, f)| pat.score(Utf32Str::new(f.trim_end_matches(".md"), &mut buf), &mut m).map(|s| (s, i))).collect();
        paths.sort_by(|x, y| y.0.cmp(&x.0));
        // per query word: matching term ids with weighted score
        let atoms: Vec<HashMap<u32, f64>> = q.split_whitespace().map(|w| {
            let atom = Atom::new(w, CaseMatching::Smart, Normalization::Smart, AtomKind::Fuzzy, false);
            let mut hits = HashMap::new();
            for (id, term) in terms.iter().enumerate() {
                if let Some(s) = atom.score(Utf32Str::new(term, &mut buf), &mut m) {
                    let idf = ((nb - df[id] as f64 + 0.5) / (df[id] as f64 + 0.5) + 1.0).ln();
                    hits.insert(id as u32, s as f64 * idf);
                }
            }
            hits
        }).collect();
        let mut best: HashMap<usize, f64> = HashMap::new();
        for (fi, set) in &blocks {
            let mut total = 0.0; let mut ok = true;
            for h in &atoms { let s = set.iter().filter_map(|id| h.get(id)).cloned().fold(f64::NAN, f64::max); if s.is_nan() { ok = false; break; } total += s; }
            if ok { let e = best.entry(*fi).or_insert(0.0); if total > *e { *e = total; } }
        }
        let mut text: Vec<(f64, usize)> = best.into_iter().map(|(k, v)| (v, k)).collect();
        text.sort_by(|x, y| y.0.partial_cmp(&x.0).unwrap());
        let ms = t.elapsed().as_secs_f64() * 1000.0;
        let j = |v: Vec<usize>| v.iter().take(100).map(|x| x.to_string()).collect::<Vec<_>>().join(",");
        println!("{{\"ms\":{:.1},\"paths\":[{}],\"pathsN\":{},\"text\":[{}],\"textN\":{}}}", ms, j(paths.iter().map(|x| x.1).collect()), paths.len(), j(text.iter().map(|x| x.1).collect()), text.len());
    }
}
