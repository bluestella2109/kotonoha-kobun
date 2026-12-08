export type JodoshiConnectionGroup =
  | '未然形'
  | '連用形'
  | '終止形'
  | '体言・連体形'
  | '体言'
  | 'その他';

export interface JodoshiMeaningItem {
  number: string;
  label: string;
  gloss: string;
}

export interface JodoshiConjugations {
  mizen: string;
  renyo: string;
  shushi: string;
  rentai: string;
  izen: string;
  meirei: string;
}

export interface JodoshiEntry {
  id: number;
  word: string;
  connectionGroup: JodoshiConnectionGroup;
  kindGroupId: string;
  kindGroupLabel: string;
  meaningsRaw: string;
  meanings: JodoshiMeaningItem[];
  conjugations: JodoshiConjugations;
  conjugationType: string;
  connectionDetail: string;
  mnemonic: string;
  identificationTip: string;
}

function parseJodoshiMeanings(raw: string): JodoshiMeaningItem[] {
  const parts = raw
    .split('/')
    .map(p => p.trim())
    .filter(Boolean);

  const circled = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

  return parts.map((part, idx) => {
    const normalized = /^[①②③④⑤⑥⑦⑧]/.test(part)
      ? part
      : `${circled[idx] || `${idx + 1}.`}${part}`;

    const m = normalized.match(/^([①②③④⑤⑥⑦⑧]|\d+\.)\s*([^()（）]+)(?:[(（]([^)）]*)[)）])?/);
    if (m) {
      return {
        number: m[1],
        label: m[2].trim(),
        gloss: (m[3] || '').trim(),
      };
    }
    return {
      number: circled[idx] || `${idx + 1}.`,
      label: normalized,
      gloss: '',
    };
  });
}

function createEntry(
  data: Omit<JodoshiEntry, 'meanings'>
): JodoshiEntry {
  return {
    ...data,
    meanings: parseJodoshiMeanings(data.meaningsRaw),
  };
}

export const JODOSHI_CONNECTION_GROUPS: JodoshiConnectionGroup[] = [
  '未然形',
  '連用形',
  '終止形',
  '体言・連体形',
  '体言',
  'その他',
];

export const JODOSHI_ENTRIES: JodoshiEntry[] = [
  createEntry({
    id: 1,
    word: 'る',
    connectionGroup: '未然形',
    kindGroupId: 'passive_respect_spontaneous_potential',
    kindGroupLabel: '受身・尊敬\n自発・可能',
    meaningsRaw:
      '①受身(〜れる、〜られる)/②尊敬(〜れる、〜られる、〜なさる、〜になる)/③自発(〈自然と〉〜なる、〜せずにはいられない)/④可能(〜できる)',
    conjugations: {
      mizen: 'れ',
      renyo: 'れ',
      shushi: 'る',
      rentai: 'るる',
      izen: 'るれ',
      meirei: 'れよ',
    },
    conjugationType: '下二段型',
    connectionDetail: '四段・ナ変・ラ変動詞の未然形',
    mnemonic:
      '「る・らる」は四つの意味「ウ・ソ・ジ・カ（受身・尊敬・自発・可能）」！四段（しだん）・ナ変・ラ変には短い「る」がつく（「シ・ナ・ラに『る』」）',
    identificationTip:
      '下に打消・反語が来たら「可能」、心情語（思ふ・泣く・偲ぶ）なら「自発」、動作主が高貴なら「尊敬」、被害「〜に／〜より」があれば「受身」と判別！',
  }),
  createEntry({
    id: 2,
    word: 'らる',
    connectionGroup: '未然形',
    kindGroupId: 'passive_respect_spontaneous_potential',
    kindGroupLabel: '受身・尊敬\n自発・可能',
    meaningsRaw:
      '①受身(〜れる、〜られる)/②尊敬(〜れる、〜られる、〜なさる、〜になる)/③自発(〈自然と〉〜なる、〜せずにはいられない)/④可能(〜できる)',
    conjugations: {
      mizen: 'られ',
      renyo: 'られ',
      shushi: 'らる',
      rentai: 'らるる',
      izen: 'らるれ',
      meirei: 'られよ',
    },
    conjugationType: '下二段型',
    connectionDetail: '四段・ナ変・ラ変以外の動詞の未然形',
    mnemonic:
      '「四・ナ・ラ」以外の動詞（上一段・上二段・下一段・下二段・カ変・サ変）の未然形につくのが「らる」！活用は下二段型（られ・られ・らる・らるる・らるれ・られよ）',
    identificationTip:
      '下二段動詞の「見らる」「せらる」など、直前が「四・ナ・ラ」以外の未然形なら「らる」。自発・可能に命令形はない点も頻出！',
  }),
  createEntry({
    id: 3,
    word: 'す',
    connectionGroup: '未然形',
    kindGroupId: 'causative_respect',
    kindGroupLabel: '使役・尊敬',
    meaningsRaw: '①使役(〜せる、〜させる)/②尊敬(お〜になる、〜なさる)',
    conjugations: {
      mizen: 'せ',
      renyo: 'せ',
      shushi: 'す',
      rentai: 'する',
      izen: 'すれ',
      meirei: 'せよ',
    },
    conjugationType: '下二段型',
    connectionDetail: '四段・ナ変・ラ変動詞の未然形',
    mnemonic:
      '「す・さす・しむ」は「使役・尊敬」！直前が四段・ナ変・ラ変の未然形なら短い「す」。下に「たまふ」「おはします」等が伴えば最高敬語（尊敬）の目印！',
    identificationTip:
      '単独の「す」はほぼ「使役（〜に〜させる）」。「せ＋たまふ」「せ＋おはします」と敬語補助動詞を伴うときは「尊敬」！',
  }),
  createEntry({
    id: 4,
    word: 'さす',
    connectionGroup: '未然形',
    kindGroupId: 'causative_respect',
    kindGroupLabel: '使役・尊敬',
    meaningsRaw: '①使役(〜せる、〜させる)/②尊敬(お〜になる、〜なさる)',
    conjugations: {
      mizen: 'させ',
      renyo: 'させ',
      shushi: 'さす',
      rentai: 'さする',
      izen: 'さすれ',
      meirei: 'させよ',
    },
    conjugationType: '下二段型',
    connectionDetail: '四段・ナ変・ラ変以外の動詞の未然形',
    mnemonic:
      '「四・ナ・ラ」以外の動詞につく使役・尊敬が「さす」！活用は「させ・させ・さす・さする・さすれ・させよ」の下二段型',
    identificationTip:
      '直後に「たまふ」「おはします」が来たら「尊敬（お〜になる）」、使役の相手「〜に」があれば「使役（〜させる）」。',
  }),
  createEntry({
    id: 5,
    word: 'しむ',
    connectionGroup: '未然形',
    kindGroupId: 'causative_respect',
    kindGroupLabel: '使役・尊敬',
    meaningsRaw: '①使役(〜せる、〜させる)/②尊敬(お〜になる、〜なさる)',
    conjugations: {
      mizen: 'しめ',
      renyo: 'しめ',
      shushi: 'しむ',
      rentai: 'しぬる',
      izen: 'しむれ',
      meirei: 'しめよ',
    },
    conjugationType: '下二段型',
    connectionDetail: '活用語の未然形',
    mnemonic:
      '漢文訓読・軍記物でよく出る「しむ」！どんな活用語の未然形にもつき、「しめ＋たまふ」なら尊敬、単独なら使役！',
    identificationTip:
      '「す・さす」と違って動詞以外（形容詞・形容動詞・助動詞）の未然形にも接続できるのがポイント。',
  }),
  createEntry({
    id: 6,
    word: 'ず',
    connectionGroup: '未然形',
    kindGroupId: 'negation',
    kindGroupLabel: '打消',
    meaningsRaw: '①打消(〜ない)',
    conjugations: {
      mizen: '(ず)/ざら',
      renyo: 'ず/ざり',
      shushi: 'ず/',
      rentai: 'ぬ/ざる',
      izen: 'ね/ざれ',
      meirei: '/ざれ',
    },
    conjugationType: '特殊型',
    connectionDetail: '活用語の未然形',
    mnemonic:
      '打消「ず」の本活用「（ず）・ず・ず・ぬ・ね・〇」と補助活用「ざら・ざり・〇・ざる・ざれ・ざれ」！下に助動詞が続くときは左列のラ変系「ざら・ざり・ざる・ざれ」を使う',
    identificationTip:
      '連体形「ぬ」は完了「ぬ（終止形・連用形接続）」と見分ける！直前が未然形なら打消「ず」、直前が連用形なら完了「ぬ」！',
  }),
  createEntry({
    id: 7,
    word: 'む〈ん〉',
    connectionGroup: '未然形',
    kindGroupId: 'conjecture',
    kindGroupLabel: '推量',
    meaningsRaw:
      '①推量(〜だろう)/②意志(〜う、〜よう、〜つもりだ)/③適当・勧誘(〜がよい、〜てください)/④仮定、婉曲(〜としたら、〜ような)',
    conjugations: {
      mizen: '◯',
      renyo: '◯',
      shushi: 'む〈ん〉',
      rentai: 'む〈ん〉',
      izen: 'め',
      meirei: '◯',
    },
    conjugationType: '四段型',
    connectionDetail: '活用語の未然形',
    mnemonic:
      '「む（ん）」の5意味「スイ・イ・テ・カ・エ（推量・意志・適当勧誘・仮定・婉曲）」！主語が1人称なら「意志」、2人称なら「適当・勧誘」、3人称なら「推量」、文中の連体形（む＋名詞）なら「仮定・婉曲」',
    identificationTip:
      '文末「む」＝推量・意志・勧誘、文中「む＋名詞／助詞（に・を・ば）」＝仮定・婉曲と位置で見分ける！',
  }),
  createEntry({
    id: 8,
    word: 'むず〈んず〉',
    connectionGroup: '未然形',
    kindGroupId: 'conjecture',
    kindGroupLabel: '推量',
    meaningsRaw:
      '①推量(〜だろう)/②意志(〜う、〜よう、〜つもりだ)/③適当・勧誘(〜がよい、〜てください)/④仮定、婉曲(〜としたら、〜ような)',
    conjugations: {
      mizen: '◯',
      renyo: '◯',
      shushi: 'むず〈んず〉',
      rentai: 'むずる〈んずる〉',
      izen: 'むずれ〈んずれ〉',
      meirei: '◯',
    },
    conjugationType: 'サ変型',
    connectionDetail: '活用語の未然形',
    mnemonic:
      '「む＋と＋す」が縮まって「むず（んず）」！「〜とする＝〜だろう／〜するつもりだ」とサ変型（〇・〇・むず・むずる・むずれ・〇）に活用する',
    identificationTip:
      '活用はサ変型。「む」より話し言葉・会話文でよく使われ、推量・意志の意味が中心。',
  }),
  createEntry({
    id: 9,
    word: 'まし',
    connectionGroup: '未然形',
    kindGroupId: 'conjecture',
    kindGroupLabel: '推量',
    meaningsRaw:
      '①反実仮想(もしも〜としたら〜だろうに)/②ためらいの意志・実現不可能な希望(〜しようかしら・できれば、〜ならよかったのに)',
    conjugations: {
      mizen: 'ましか/(ませ)',
      renyo: '◯',
      shushi: 'まし',
      rentai: 'まし',
      izen: 'ましか',
      meirei: '◯',
    },
    conjugationType: '特殊型',
    connectionDetail: '活用語の未然形',
    mnemonic:
      '「〜せば（ましかば）…まし」＝もし〜だったなら、〜だろうに（反実仮想）！疑問語「なにを〜まし」と来たら「ためらいの意志（〜しようかしら）」！',
    identificationTip:
      '活用が特殊「ましか（ませ）・〇・まし・まし・ましか・〇」。形容詞の「〜まし（うらやまし等）」と混同注意！',
  }),
  createEntry({
    id: 10,
    word: 'じ',
    connectionGroup: '未然形',
    kindGroupId: 'negative_conjecture',
    kindGroupLabel: '打消推量',
    meaningsRaw: '①打消推量(〜ないだろう、〜まい)/②打消意志(〜ないつもりだ、〜まい)',
    conjugations: {
      mizen: '◯',
      renyo: '◯',
      shushi: 'じ',
      rentai: 'じ',
      izen: 'じ',
      meirei: '◯',
    },
    conjugationType: '無変化型',
    connectionDetail: '活用語の未然形',
    mnemonic:
      '「む」の打消バージョンが「じ」！活用は形が変わらない無変化型（〇・〇・じ・じ・じ・〇）。1人称なら「打消意志」、その他は「打消推量」',
    identificationTip:
      '「まじ」と違い婉曲や不可能はなく、「打消推量」「打消意志」の2つに絞って訳せばOK！',
  }),
  createEntry({
    id: 11,
    word: 'まほし',
    connectionGroup: '未然形',
    kindGroupId: 'desire',
    kindGroupLabel: '希望',
    meaningsRaw: '①希望(〜たい)',
    conjugations: {
      mizen: '(まほしく)/まほしから',
      renyo: 'まほしく/まほしから',
      shushi: 'まほし/',
      rentai: 'まほしき/まほしかる',
      izen: 'まほしかれ/',
      meirei: '◯',
    },
    conjugationType: '形容詞型',
    connectionDetail: '活用語の未然形',
    mnemonic:
      '「ま（むの未然）＋ほし（欲しい）」＝「〜たい（希望）」！平安時代の希望の代表で、ク活用の形容詞型（く・かり型）',
    identificationTip:
      '未然形接続＝「まほし」、連用形接続＝「たし」（鎌倉以降に多い）と接続の違いも押さえよう！',
  }),
  createEntry({
    id: 12,
    word: 'き',
    connectionGroup: '連用形',
    kindGroupId: 'past',
    kindGroupLabel: '過去',
    meaningsRaw: '①過去(〜た)',
    conjugations: {
      mizen: '(せ)',
      renyo: '◯',
      shushi: 'き',
      rentai: 'し',
      izen: 'しか',
      meirei: '◯',
    },
    conjugationType: '特殊型',
    connectionDetail: '活用語の連用形(カ変・サ変には特殊)',
    mnemonic:
      '直接体験の過去「き」は「（せ）・〇・き・し・しか・〇」！「カ変未然こ＋し・しか」「サ変未然せ＋き・連用し＋し・しか」の「コシ・キシカ」が最重要！',
    identificationTip:
      'サ変の「し」＋過去の「し」で「せし（した）」、カ変は「来（こ）し（来た）」「来（き）しか（来たところ）」と接続が特殊。',
  }),
  createEntry({
    id: 13,
    word: 'けり',
    connectionGroup: '連用形',
    kindGroupId: 'past_exclamation',
    kindGroupLabel: '過去・詠嘆',
    meaningsRaw: '①過去(〜た、〜たそうだ)/②詠嘆(〜たなあ、〜ことよ)',
    conjugations: {
      mizen: '(けら)',
      renyo: '◯',
      shushi: 'けり',
      rentai: 'ける',
      izen: 'けれ',
      meirei: '◯',
    },
    conjugationType: 'ラ変型',
    connectionDetail: '活用語の連用形',
    mnemonic:
      '語りや伝聞の過去「けり」＝「（けら）・〇・けり・ける・けれ・〇」（ラ変型）！和歌・会話文の「〜けり／〜けるかな」は「詠嘆（〜だなあ）」！',
    identificationTip:
      '物語の地の文は「過去（〜た）」、和歌や感動した会話文なら「詠嘆（〜だなあ・〜ことよ）」で訳し分ける。',
  }),
  createEntry({
    id: 14,
    word: 'つ',
    connectionGroup: '連用形',
    kindGroupId: 'completion',
    kindGroupLabel: '完了・強意',
    meaningsRaw:
      '①完了(〜た、〜てしまう、〜てしまった)/②強意(きっと〜、たしかに〜、〜てしまう)/③並列(〜たり〜たり)',
    conjugations: {
      mizen: 'て',
      renyo: 'て',
      shushi: 'つ',
      rentai: 'つる',
      izen: 'つれ',
      meirei: 'てよ',
    },
    conjugationType: '下二段型',
    connectionDetail: '活用語の連用形',
    mnemonic:
      '完了「つ」は「て・て・つ・つる・つれ・てよ」の下二段型！「てむ・てまし・てべし」のように下に推量「む・べし」が来たら「強意（きっと〜）」！',
    identificationTip:
      '「〜つ〜つ」と対句で並べば「並列（〜たり〜たり）」、直後に推量・意志の助動詞があれば「強意（きっと〜）」。',
  }),
  createEntry({
    id: 15,
    word: 'ぬ',
    connectionGroup: '連用形',
    kindGroupId: 'completion',
    kindGroupLabel: '完了・強意',
    meaningsRaw:
      '①完了(〜た、〜てしまう、〜てしまった)/②強意(きっと〜、たしかに〜、〜てしまう)/③並列(〜たり〜たり)',
    conjugations: {
      mizen: 'な',
      renyo: 'に',
      shushi: 'ぬ',
      rentai: 'ぬる',
      izen: 'ぬれ',
      meirei: 'ね',
    },
    conjugationType: 'ナ変型',
    connectionDetail: '活用語の連用形',
    mnemonic:
      '完了「ぬ」は「な・に・ぬ・ぬる・ぬれ・ね」のナ変型！「なむ・ぬべし」のように推量系が続けば「強意（きっと〜）」！',
    identificationTip:
      '直前が「連用形」なら完了「ぬ」（未然形なら打消「ず」の連体形）。「なむ」は未然形接続なら願望終助詞、連用形接続なら強意「な」＋推量「む」！',
  }),
  createEntry({
    id: 16,
    word: 'たり',
    connectionGroup: '連用形',
    kindGroupId: 'completion_continuation',
    kindGroupLabel: '完了・存続',
    meaningsRaw: '①完了(〜た、〜てしまった)/②存続(〜ている、〜てある)',
    conjugations: {
      mizen: 'たら',
      renyo: 'たり',
      shushi: 'たり',
      rentai: 'たる',
      izen: 'たれ',
      meirei: '(たれ)',
    },
    conjugationType: 'ラ変型',
    connectionDetail: '活用語の連用形',
    mnemonic:
      '「て＋あり」＝「たり」！連用形接続は「完了・存続（〜た／〜ている）」（体言接続の「たり」＝断定と混同しないよう接続で一発判別！）',
    identificationTip:
      '直前が連用形（動詞・助動詞）なら「完了・存続」、直前が名詞（体言）なら「断定」の「たり」。',
  }),
  createEntry({
    id: 17,
    word: 'けむ〈けん〉',
    connectionGroup: '連用形',
    kindGroupId: 'past_conjecture',
    kindGroupLabel: '過去推量',
    meaningsRaw:
      '①過去推量(〜ただろう)/②過去の原因推量(〈どうして〉〜たのだろう、〜からだったのだろう)/③過去の伝聞・婉曲(〜たとかいう、〜たような)',
    conjugations: {
      mizen: '◯',
      renyo: '◯',
      shushi: 'けむ〈けん〉',
      rentai: 'けむ〈けん〉',
      izen: 'けめ',
      meirei: '◯',
    },
    conjugationType: '四段型',
    connectionDetail: '活用語の連用形',
    mnemonic:
      '過去「き（け）」＋推量「む」＝「けむ（過去推量）」！連用形に接続し、「む」と同じく疑問語と組めば「過去の原因推量」、名詞の前なら「過去の伝聞・婉曲」！',
    identificationTip:
      '現在推量「らむ」（終止形接続）と対にして、「連用形＋けむ＝過去」「終止形＋らむ＝現在」と覚えよう。',
  }),
  createEntry({
    id: 18,
    word: 'たし',
    connectionGroup: '連用形',
    kindGroupId: 'desire_renyo',
    kindGroupLabel: '希望',
    meaningsRaw: '①希望(〜たい)',
    conjugations: {
      mizen: '(たく)/たから',
      renyo: 'たく/たかり',
      shushi: 'たし/',
      rentai: 'たき/たかる',
      izen: 'たけれ/',
      meirei: '◯',
    },
    conjugationType: '形容詞型',
    connectionDetail: '活用語の連用形',
    mnemonic:
      '現代の「〜たい」のもと「たし」！活用語の連用形につき、形容詞型（く・かり型）。同じ希望でも「まほし」は未然形、「たし」は連用形接続！',
    identificationTip:
      '「〜たう（連用形ウ音便）」の形で出てくることも多い。中世以降（徒然草・平家物語など）の定番助動詞。',
  }),
  createEntry({
    id: 19,
    word: 'らむ〈らん〉',
    connectionGroup: '終止形',
    kindGroupId: 'present_conjecture',
    kindGroupLabel: '現在推量',
    meaningsRaw:
      '①現在推量(今ごろは〜ているだろう)/②現在の原因推量(〈どうして〉〜ているのだろう、〜からなのだろう)/③伝聞・婉曲(〜という、〜そうだ、〜ような)',
    conjugations: {
      mizen: '◯',
      renyo: '◯',
      shushi: 'らむ〈らん〉',
      rentai: 'らむ〈らん〉',
      izen: 'らめ',
      meirei: '◯',
    },
    conjugationType: '四段型',
    connectionDetail: '活用語の終止形(ラ変には連体形)',
    mnemonic:
      '「らむ」は【今・目の前にないこと】を推量する「現在推量（今ごろ〜ているだろう）」！疑問語（など・いかで等）と結べば「現在の原因推量」',
    identificationTip:
      '接続が「終止形（ラ変は連体形）」！同じ韻の「けむ（過去）」と「らむ（現在）」を比較して確実に区別しよう。',
  }),
  createEntry({
    id: 20,
    word: 'らし',
    connectionGroup: '終止形',
    kindGroupId: 'presumption',
    kindGroupLabel: '推定',
    meaningsRaw: '①推定(〜らしい、〜にちがいない)',
    conjugations: {
      mizen: '◯',
      renyo: '◯',
      shushi: 'らし',
      rentai: 'らし',
      izen: 'らし',
      meirei: '◯',
    },
    conjugationType: '無変化型',
    connectionDetail: '活用語の終止形(ラ変には連体形)',
    mnemonic:
      '根拠のある「推定」の「らし」＝形が変わらない無変化型（〇・〇・らし・らし・らし・〇）！「〜けらし（ける＋らし）」の短縮形で和歌に頻出',
    identificationTip:
      '同じ推定でも根拠がはっきりしているときに使う「〜らしい・〜にちがいない」。',
  }),
  createEntry({
    id: 21,
    word: 'めり',
    connectionGroup: '終止形',
    kindGroupId: 'presumption_euphemism',
    kindGroupLabel: '推定・婉曲',
    meaningsRaw:
      '①推定(〈見たところ〉〜ようだ、〜と見える)/②婉曲(〜ようだ、〜ように思われる)',
    conjugations: {
      mizen: '◯',
      renyo: '(めり)',
      shushi: 'めり',
      rentai: 'ぬる',
      izen: 'めれ',
      meirei: '◯',
    },
    conjugationType: 'ラ変型',
    connectionDetail: '活用語の終止形(ラ変には連体形)',
    mnemonic:
      '「目（め）＋あり」＝目に見える！「視覚的な推定・婉曲（見たところ〜ようだ）」の「めり」！（聞く「なり」と「目＝めり／耳＝なり」でペア暗記）',
    identificationTip:
      '直前が撥音便・省略（「あんめり」＝あるめり等）になることもある。視覚の根拠なら「めり」！',
  }),
  createEntry({
    id: 22,
    word: 'べし',
    connectionGroup: '終止形',
    kindGroupId: 'beshi_maji',
    kindGroupLabel: '推量・意志・当然\n適当・可能・命令',
    meaningsRaw:
      '①推量(〜だろう、〜そうだ、〜ようだ)/②意志(〜う、〜よう、〜つもりだ)/③当然・義務(〜はずだ、〜ければならない)/④適当・勧誘(〜がよい)/⑤可能(〜ことができる)/⑥命令(〜せよ)',
    conjugations: {
      mizen: '(べく)/べから',
      renyo: 'べく/(べかり)',
      shushi: 'べし/',
      rentai: 'べき/べかる',
      izen: 'べけれ/',
      meirei: '◯',
    },
    conjugationType: '形容詞型',
    connectionDetail: '活用語の終止形(ラ変には連体形)',
    mnemonic:
      '超重要「べし」の6意味「スイ・イ・ト・テ・カ・メ（推量・意志・当然・適当・可能・命令）」！形容詞ク活用型「べく（べから）・べく（べかり）・べし・べき（べかる）・べけれ・〇」',
    identificationTip:
      '1人称なら「意志」、2人称なら「適当・命令」、打消を伴えば「可能（〜できそうもない）」になりやすい！',
  }),
  createEntry({
    id: 23,
    word: 'まじ',
    connectionGroup: '終止形',
    kindGroupId: 'beshi_maji',
    kindGroupLabel: '打消推量・意志・当然\n不適当・禁止・不可能',
    meaningsRaw:
      '①打消推量(〜ないだろう、〜まい)/②打消意志(〜ないつもりだ)/③打消当然(〜はずがない、〜ないに違いない)/④不適当・禁止(〜ないがよい、てはならない)/⑤不可能(〜できそうもない)',
    conjugations: {
      mizen: '(まじく)/まじから',
      renyo: 'まじく/まじかり',
      shushi: 'まじ/',
      rentai: 'まじき/まじかる',
      izen: 'まじけれ/',
      meirei: '◯',
    },
    conjugationType: '形容詞型',
    connectionDetail: '活用語の終止形(ラ変には連体形)',
    mnemonic:
      '「べし」を丸ごと反対（打消）にしたのが「まじ」！シク活用の形容詞型（まじく・まじかり〜）。意味は「スイ・イ・ト・キ（禁止）・カ」の5打消',
    identificationTip:
      '同じ打消推量・意志の「じ」より意味が広く、禁止「〜てはならない」・不可能「〜できない」が出題されやすい！',
  }),
  createEntry({
    id: 24,
    word: 'なり',
    connectionGroup: '終止形',
    kindGroupId: 'hearsay_presumption',
    kindGroupLabel: '伝聞・推定',
    meaningsRaw:
      '①伝聞(〜そうだ、〜という)/②推定(〈聞いたところ〉〜ようだ)',
    conjugations: {
      mizen: '◯',
      renyo: '(なり)',
      shushi: 'なり',
      rentai: 'なる',
      izen: 'なれ',
      meirei: '◯',
    },
    conjugationType: 'ラ変型',
    connectionDetail: '活用語の終止形(ラ変には連体形)',
    mnemonic:
      '「音（ね）＋あり」＝耳から聞こえる！終止形接続の「なり」は「伝聞・推定（〜そうだ／聞いたところ〜ようだ）」！（断定「なり」と絶対区別！）',
    identificationTip:
      '直前が「終止形（またはラ変連体形「なる」＋なり＝あんなり／あなり）」なら伝聞・推定！音や声の語とよく共起する。',
  }),
  createEntry({
    id: 25,
    word: 'なり',
    connectionGroup: '体言・連体形',
    kindGroupId: 'assertion_nari',
    kindGroupLabel: '断定・存在',
    meaningsRaw:
      '①断定(〜だ、〜である)/②所在・存在(〜にいる、〜にある)',
    conjugations: {
      mizen: 'なら/',
      renyo: 'なり/に',
      shushi: 'なり/',
      rentai: 'なる/',
      izen: 'なれ/',
      meirei: '(なれ)/',
    },
    conjugationType: '形容動詞型',
    connectionDetail: '体言や活用語の連体形',
    mnemonic:
      '「に＋あり」＝断定「なり」（〜だ・〜である）！連用形に「に」があるのが目印（形容動詞型：なら・なり（に）・なり・なる・なれ・（なれ））。場所の名詞につくと「存在（〜にいる・ある）」',
    identificationTip:
      '「体言・連体形＋なり」＝断定、「終止形（ラ変連体）＋なり」＝伝聞・推定。撥音便はどちらも「あなり」になり得るので文脈（聴覚か断定か）も見よう！',
  }),
  createEntry({
    id: 26,
    word: 'たり',
    connectionGroup: '体言',
    kindGroupId: 'assertion_tari',
    kindGroupLabel: '断定',
    meaningsRaw: '①断定(〜だ、〜である)',
    conjugations: {
      mizen: 'たら/',
      renyo: 'たり/と',
      shushi: 'たり/',
      rentai: 'たる/',
      izen: 'たれ/',
      meirei: 'たれ/',
    },
    conjugationType: '形容動詞型',
    connectionDetail: '体言',
    mnemonic:
      '「と＋あり」＝漢文由来の断定「たり」！名詞（体言）だけにつき、連用形に「と」がある（形容動詞タリ活用型：たら・たり（と）・たり・たる・たれ・たれ）',
    identificationTip:
      '連用形接続の完了・存続「たり」とは接続（体言 vs 連用形）と活用（と vs なし）で100%見分けられる！',
  }),
  createEntry({
    id: 27,
    word: 'り',
    connectionGroup: 'その他',
    kindGroupId: 'completion_ri',
    kindGroupLabel: '完了・存続',
    meaningsRaw: '①完了(〜た、〜てしまった)/②存続(〜ている、〜てある)',
    conjugations: {
      mizen: 'ら',
      renyo: 'り',
      shushi: 'り',
      rentai: 'る',
      izen: 'れ',
      meirei: '(れ)',
    },
    conjugationType: 'ラ変型',
    connectionDetail: '四段已然・サ変未然',
    mnemonic:
      '接続が「サミシイ（サ変未然＋四段已然）」＝エ段音（「せ」や四段の「け・せ・て・へ・め・れ」）につく「り」！「咲け＋り」「せ＋り」で完了・存続！',
    identificationTip:
      '「エ段音＋り」が合言葉（「寂しいリカちゃん：サ未・四已」）。四段動詞の活用語尾と区別するなら「咲け（已然）＋り（存続）」！',
  }),
  createEntry({
    id: 28,
    word: 'ごとし',
    connectionGroup: 'その他',
    kindGroupId: 'comparison',
    kindGroupLabel: '比況・例示',
    meaningsRaw: '①比況(〜ようだ)/②例示(〜ような、〜など)',
    conjugations: {
      mizen: '(ごとく)',
      renyo: 'ごとく',
      shushi: 'ごとし',
      rentai: 'ごとき',
      izen: '◯',
      meirei: '◯',
    },
    conjugationType: '形容詞型',
    connectionDetail: '体言や活用語の連体形・助詞「が」「の」',
    mnemonic:
      '比況の「ごとし」＝「（ごとく）・ごとく・ごとし・ごとき・〇・〇」（形容詞ク活用型、語幹「ごと」＋「し」）！「〜のようだ（比況）」「〜のような（例示）」',
    identificationTip:
      '直前に「が・の」が来ることが多い（例：「夢のごとし」）。「ごとくなり」のように使われることもある。',
  }),
];
