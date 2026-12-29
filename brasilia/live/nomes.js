// Filtro simples de nomes e leitura de votos. Não mostra comentários: só o nome vai para a tela.
(function (G) {
  const TAM = 14;
  // proibido em qualquer pedaço de uma palavra
  const DENTRO = ['caralh', 'karalh', 'buceta', 'boceta', 'xoxot', 'xereca', 'punhet', 'piroca', 'porra', 'merda', 'foder', 'fuder', 'fodase', 'fodid', 'fudid', 'arrombad', 'viado', 'viadinh', 'viadao', 'bicha', 'baitola', 'boiola', 'sapatao', 'traveco', 'putinh', 'putaria', 'putona', 'putao', 'seuputo', 'suaputa', 'filhodaput', 'filhadaput', 'pvta', 'fdp', 'vsf', 'vtnc', 'pqp', 'vagabund', 'vadia', 'piranha', 'rapariga', 'quenga', 'cuzao', 'cuzinh', 'paunocu', 'pauduro', 'meupau', 'corno', 'otario', 'babaca', 'imbecil', 'idiota', 'retardad', 'mongol', 'macaco', 'crioulo', 'estupr', 'pedofil', 'nazis', 'hitler', 'siririca', 'boquete', 'gozad', 'chupador', 'chupameu', 'esperma', 'desgracad', 'vaitoma', 'vaisefod', 'fuck', 'bitch', 'nigger', 'nigga', 'faggot', 'whore', 'dildo', 'penis', 'vagina', 'porno', 'pornh', 'xvideo', 'onlyfans', 'suicid', 'sematar', 'semata'];
  // destas, vale até com espaço no meio ("cara lho")
  const FORTES = ['caralh', 'buceta', 'boceta', 'punhet', 'piroca', 'arrombad', 'filhodaput', 'filhadaput', 'paunocu', 'estupr', 'pedofil', 'xereca', 'boquete', 'cuzao', 'cuzinh', 'fodase', 'vaitomarno', 'vaisefod', 'chupameu'];
  // proibido só quando é a palavra inteira (evita barrar Cunha, Paula, Assis, Rolando...). "Pinto" é sobrenome e passa.
  const INTEIRA = ['cu', 'cus', 'pau', 'pica', 'puta', 'puto', 'putas', 'tnc', 'krl', 'crl', 'bct', 'ppk', 'foda', 'fode', 'rola', 'xota', 'xana', 'macaca', 'gay', 'nazi', 'ass', 'cum', 'sex', 'sexo', 'sexy', 'porn', 'dick', 'cock', 'pussy', 'slut', 'rape', 'bosta', 'cocaina', 'maconha', 'anal', 'anus', 'tits', 'kkk', 'pcc'];
  const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i' };
  const AURAS = /laura|maura|isaura|restaura|instaura|minotaura|centaura/g; // palavras comuns que contêm a proibida
  const NOMES_BONS = /(?:sil|li|fla|ota|octa|oli)via(?=d)|silva(?=dia)|(?:n|l)otario/g; // @silviadonato, @silvadias, @notario
  const seco = (s) => s.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '').toLowerCase();
  const leet = (s) => s.replace(/[01345678@$!|]/g, (c) => LEET[c] || c);
  const junta = (s) => s.replace(/(.)\1+/g, '$1');

  function ofende(nome) {
    const base = seco(nome);
    if (/\p{L}[*#]+\p{L}/u.test(base)) return true; // p*ta
    for (const v of [base, leet(base), leet(base.replace(/1/g, 'l'))]) {
      const partes = v.split(/[^a-z]+/).filter(Boolean), tudo = partes.join('');
      if (partes.length > 1 && partes.every((p) => p.length <= 3)) partes.push(tudo); // "p u t a", "ca-ra-lho"
      for (const p of partes) {
        const j = junta(p), q = p.replace(NOMES_BONS, ' '), jq = j.replace(NOMES_BONS, ' ');
        if (INTEIRA.includes(p) || INTEIRA.includes(j)) return true;
        if (/aura/.test(p.replace(AURAS, '')) || /aura/.test(j.replace(AURAS, ''))) return true;
        for (const d of DENTRO) if (q.includes(d) || jq.includes(junta(d))) return true;
      }
      for (const d of FORTES) if (junta(tudo).includes(junta(d))) return true;
    }
    return false;
  }

  // devolve o nome que pode ir para a tela, ou null quando precisa virar "Visitante N"
  function limpar(bruto) {
    let n = String(bruto == null ? '' : bruto).normalize('NFKC');
    if (/https?:|www\.|\.(com|net|br|gg|tv|me)\b/i.test(n)) return null;
    n = n.replace(/^@+/, '');
    if (ofende(n)) return null;
    n = n.replace(/-[a-z0-9]{2,4}$/i, (m) => (/\d/.test(m) ? '' : m)); // rabinho automático dos @ do YouTube
    n = n.replace(/[^\p{Script=Latin}\p{N} ._'-]/gu, '').replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (n.replace(/\D/g, '').length >= 8) n = n.replace(/[\d-]+/g, ' ').replace(/\s+/g, ' ').trim(); else if (/\d{5,}/.test(n)) n = n.replace(/\d{5,}/g, '').trim(); // telefone e afins
    if (n.length > TAM) n = n.slice(0, TAM - 1).trim() + '…';
    if (!/\p{L}/u.test(n) || n.replace(/[^\p{L}]/gu, '').length < 2 || ofende(n)) return null;
    return n;
  }

  // "7", "#7", "voto no 7!!", "é o pombo 7" viram 7. Frase solta com número não vira voto.
  const PALAVRAS = /\b(eu|voto|votei|vota|votem|voltem|no|na|nº|n|o|a|e|eh|pombo|numero|num|acho|que|foi|assassino|culpado|certeza|so|pode|ser|com|do|da|kk+|suspeito|certo|gente|esse|aquele|ta)\b/g;
  function lerVoto(texto, max) {
    const t = seco(String(texto || '').normalize('NFKC').replace(/[\uFE0F\u20E3]/g, ' '));
    if (t.length > 45) return null;
    const nums = [...new Set((t.match(/\d+/g) || []).map(Number))];
    if (nums.length !== 1 || nums[0] < 1 || nums[0] > max) return null;
    const resto = t.replace(/\d+/g, ' ').replace(/[^a-z ]/g, ' ').replace(PALAVRAS, ' ').trim();
    return resto ? null : nums[0];
  }
  // "voto Dona Cida" também vale: só quando a frase é o nome de UM pombo vivo
  function lerNome(texto, pombos) {
    const t = seco(String(texto || '')).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); if (t.length > 45) return null;
    const chave = (n) => seco(n).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(), a = t.replace(/^(?:eu |acho que |voto |votei |no |na |e |eh |o |a |foi )+/, '');
    const l = pombos.filter((p) => { const n = chave(p.nome); return n.length > 2 && (n === t || n === a); });
    return l.length === 1 ? l[0].num : null;
  }
  G.Nomes = { lerNome, seco, limpar, ofende, lerVoto, TAM };
})(typeof window === 'undefined' ? globalThis : window);
