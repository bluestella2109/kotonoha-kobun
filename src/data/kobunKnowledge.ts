export interface CuratedRelation {
  word: string;
  kind: '類義語' | '対義語' | '関連語';
  note?: string;
}

export interface CuratedExcerpt {
  /** 古文の一節（対象語を含む短文） */
  excerpt: string;
  /** 本文中でハイライトする語形 */
  targetForm: string;
  /** 出典 */
  source: string;
  /** この文脈における現代語訳（クイズ正解選択肢） */
  contextMeaning: string;
  /** 文全体の現代語訳（解説用） */
  fullTranslation: string;
}

export interface CuratedWordKnowledge {
  mnemonic: string;
  coreImage: string;
  relations: CuratedRelation[];
  examples: CuratedExcerpt[];
}

export const CURATED_KOBUN_KNOWLEDGE: Record<string, CuratedWordKnowledge> = {
  'あはれ': {
    mnemonic: '「あっ、はれ（晴れ）やかに心が動く！」→ しみじみ深い感動（プラスにもマイナスにも使う）',
    coreImage: '思わず「ああ」と声が漏れるような深いしみじみとした感動',
    relations: [
      { word: 'をかし', kind: '対義語', note: '「あはれ」はしみじみ・感情的、「をかし」は知的・明るい趣' },
      { word: 'かなし', kind: '類義語', note: '胸が締め付けられるような愛しさ・切なさ' },
      { word: 'いとほし', kind: '類義語', note: '痛々しいほどかわいそうだ・いじらしい' },
    ],
    examples: [
      {
        excerpt: '秋は夕暮れ。夕日の差して山の端いと近うなりたるに、烏の寝どころへ行くとて、三つ四つ、二つ三つなど飛び急ぐさへあはれなり。',
        targetForm: 'あはれなり',
        source: '枕草子',
        contextMeaning: 'しみじみと趣深い',
        fullTranslation: '秋は夕暮れがよい。夕日が差して山の稜線にとても近づいたところに、カラスがねぐらへ帰ろうとして三羽四羽、二羽三羽と飛び急ぐ様子までもしみじみと趣深い。',
      },
      {
        excerpt: 'いとやんごとなき際にはあらぬが、すぐれて時めきたまふありけり。御子さへ生まれ給ひぬれば、いとどあはれにおぼす。',
        targetForm: 'あはれに',
        source: '源氏物語（桐壺参考）',
        contextMeaning: '深くかわいゆく・いとしく',
        fullTranslation: 'たいして高貴な身分ではないが、ひときわ帝の寵愛を受ける方がいらっしゃった。皇子までお生まれになったので、ますます深くいとしく思いになる。',
      },
    ],
  },
  'をかし': {
    mnemonic: '「お菓（をか）し」をもらってニッコリ！→ 明るく魅力的・趣がある・おもしろい',
    coreImage: '「あっ、素敵・おもしろい」と知的に引きつけられる明るい魅力',
    relations: [
      { word: 'あはれ', kind: '対義語', note: '情緒的「あはれ」に対し、感覚的・明るい「をかし」' },
      { word: 'おもしろし', kind: '類義語', note: '目の前がパッと開けるような趣・風情' },
      { word: 'めでたし', kind: '類義語', note: '感嘆するほど素晴らしい' },
    ],
    examples: [
      {
        excerpt: '夏は夜。月のころはさらなり。闇もなほ、蛍の多く飛び違ひたる。また、ただ一つ二つなど、ほのかにうち光りて行くもをかし。',
        targetForm: 'をかし',
        source: '枕草子',
        contextMeaning: '趣がある・風情があって素敵だ',
        fullTranslation: '夏は夜がよい。月の明るい頃はいうまでもない。闇夜でもやはり、ホタルが多く飛び交っているのや、ほんの一匹二匹がほのかに光って飛ぶのも趣がある。',
      },
      {
        excerpt: '法師の舞ひ出でたる姿、いとをかしうて、見る人みな笑ひ興じけり。',
        targetForm: 'をかしうて',
        source: '宇治拾遺物語（参考）',
        contextMeaning: 'こっけいで・おもしろくて',
        fullTranslation: '法師が踊り出た姿がとても滑稽でおもしろくて、見ている人はみな笑い興じた。',
      },
    ],
  },
  'おどろく': {
    mnemonic: '「驚（おどろ）く」はびっくりだけじゃない！寝ていて「ハッと目が覚める・気づく」が元の意味',
    coreImage: '眠っていた意識や感覚が急に呼び覚まされる（はっと気づく・目が覚める）',
    relations: [
      { word: 'さとる', kind: '類義語', note: '気づく・理解する' },
      { word: 'あやしむ', kind: '関連語', note: '不思議に思う・訝しがる' },
    ],
    examples: [
      {
        excerpt: '秋来ぬと目にはさやかに見えねども風の音にぞおどろかれぬる',
        targetForm: 'おどろかれぬる',
        source: '古今和歌集（藤原敏行）',
        contextMeaning: 'はっと気づかされた',
        fullTranslation: '秋が来たとはっきり目には見えないけれど、吹く風の音によって（秋の訪れに）はっと気づかされたことだ。',
      },
    ],
  },
  'ののしる': {
    mnemonic: '悪口ではなく「大声で騒ぐ・世間で大評判になる」→ ノーノーと大声で騒ぐ・評判が鳴り響く',
    coreImage: '大勢の声が鳴り響くほど騒ぎ立てる、また評判になる',
    relations: [
      { word: 'ささやく', kind: '対義語', note: '小声でひそかに話す' },
      { word: 'とよむ', kind: '類義語', note: '鳴り響く・騒がしくなる' },
    ],
    examples: [
      {
        excerpt: '世の中の人々、「この姫君こそ並びなけれ」とののしり合へり。',
        targetForm: 'ののしり合へり',
        source: '物語文例',
        contextMeaning: '大評判にし合っている・口々に騒ぎ立てている',
        fullTranslation: '世間の人々は「この姫君こそ比類ない美しさだ」と口々に大評判にし合っていた。',
      },
    ],
  },
  'ゆかし': {
    mnemonic: '心が対象へ「行（ゆ）きたし」→ 見たい・聞きたい・知りたい！（慕わしい）',
    coreImage: '自分の心がそちらへ惹かれて行ってしまいたいほど「知りたくてたまらない」',
    relations: [
      { word: 'なつかし', kind: '類義語', note: '身近に引き寄せたいほど心惹かれる' },
      { word: 'うとまし', kind: '対義語', note: '嫌で遠ざけたい' },
      { word: 'こころにくし', kind: '類義語', note: '奥ゆかしく心惹かれる' },
    ],
    examples: [
      {
        excerpt: '奥深き方より琴の音のかすかに聞こえければ、いかなる人の弾くならむと、いとゆかしくおぼゆ。',
        targetForm: 'ゆかしく',
        source: '源氏物語系文例',
        contextMeaning: '見たく・知りたく（興味を惹かれて）',
        fullTranslation: '建物の奥の方から琴の音が微かに聞こえてきたので、どのような人が弾いているのだろうかと、とても知りたく思われる。',
      },
    ],
  },
  'なつかし': {
    mnemonic: '「懐（なつ）く」の形容詞 → そばに寄って親しみたい・心惹かれる・慕わしい',
    coreImage: 'つい懐いて寄り添いたくなるような、親しみやすく上品な魅力',
    relations: [
      { word: 'ゆかし', kind: '類義語', note: '心が惹かれる点で共通' },
      { word: 'うとし', kind: '対義語', note: '疎遠だ・よそよそしい' },
      { word: 'うとまし', kind: '対義語', note: '嫌で近づきたくない' },
    ],
    examples: [
      {
        excerpt: '花橘の香りの、風に乗りて漂ひ来たるは、昔のことも思ひ出でられていとなつかし。',
        targetForm: 'なつかし',
        source: '古典随筆文例',
        contextMeaning: '心惹かれる・慕わしい',
        fullTranslation: '橘の花の香りが風に乗って漂ってくるのは、昔のことも思い出されてとても心惹かれ慕わしい。',
      },
    ],
  },
  'うつくし': {
    mnemonic: '現代の「美しい」より狭い！小さいものを可愛がる「かわいらしい・愛らしい」',
    coreImage: '小さくて無邪気な存在を抱きしめたくなる「かわいらしさ」',
    relations: [
      { word: 'きよらなり', kind: '類義語', note: '「きよらなり」はこの上なく気品があって美しい' },
      { word: 'らうたし', kind: '類義語', note: '守ってあげたくなるほど可憐・かわいらしい' },
      { word: 'にくし', kind: '対義語', note: '気にくわない・可愛げがない' },
    ],
    examples: [
      {
        excerpt: '雀の子を犬君が逃がしつる。伏籠の中に籠めたりつるものを、いとうつくしうて居たりつるに。',
        targetForm: 'うつくしうて',
        source: '源氏物語（若紫）',
        contextMeaning: 'かわいらしくて・愛らしくて',
        fullTranslation: 'スズメの子を犬君が逃がしてしまったのよ。伏籠の中に入れておいたのに、とてもかわいらしい様子でいたのに。',
      },
    ],
  },
  'らうたし': {
    mnemonic: '「労（らう）＝いたわる」が「甚（いた）し」→ いじらしい・かわいらしい',
    coreImage: '弱々しく可憐で、つい守りいたわってあげたくなる愛らしさ',
    relations: [
      { word: 'うつくし', kind: '類義語', note: 'かわいらしい・愛らしい' },
      { word: 'いとほし', kind: '類義語', note: 'かわいそうだ・不憫でならない' },
    ],
    examples: [
      {
        excerpt: 'まだいと小さき姫君の、涙ぐみてうなづき給ふ御姿、限りなくらうたし。',
        targetForm: 'らうたし',
        source: '物語文例',
        contextMeaning: '可憐でかわいらしい・いじらしい',
        fullTranslation: 'まだとても幼い姫君が、涙ぐんでうなずかれるお姿は、この上なく可憐でかわいらしい。',
      },
    ],
  },
  'いとほし': {
    mnemonic: '心が「痛（いと）おしい」→ ①気の毒だ・かわいそうだ ②いじらしい ③不都合だ',
    coreImage: '相手を見て胸が痛む思い（気の毒だ・放っておけずいじらしい）',
    relations: [
      { word: 'あはれ', kind: '類義語', note: 'しみじみと同情・愛情を抱く' },
      { word: 'らうたし', kind: '類義語', note: 'いじらしい・愛らしい' },
    ],
    examples: [
      {
        excerpt: '幼き子の母を慕ひて泣き明かすを見るに、まことにいとほしくおぼゆ。',
        targetForm: 'いとほしく',
        source: '説話文例',
        contextMeaning: 'かわいそうで・気の毒で',
        fullTranslation: '幼い子が母親を慕って一晩中泣き明かすのを見ると、本当にかわいそうに思われる。',
      },
    ],
  },
  'かなし': {
    mnemonic: '「悲しい」だけじゃない！胸がいっぱいで「身にしみていとしい・かわいい」が核心',
    coreImage: '切ないほど深く心が揺さぶられる（愛しい・かわいい・悲しい）',
    relations: [
      { word: 'あはれ', kind: '類義語', note: '深くしみじみとした情愛' },
      { word: 'うし', kind: '対義語', note: '辛くて嫌になる' },
    ],
    examples: [
      {
        excerpt: '妻子珍宝及王位 臨命終時不随者……ただ父母をのみぞ、かなしと思ひ奉りける。',
        targetForm: 'かなしと',
        source: '説話・和歌文例',
        contextMeaning: 'いとしい・かけがえなく大切だ',
        fullTranslation: 'ただ父と母のことだけを、胸がいっぱいになるほどいとしく大切に思い申し上げていた。',
      },
    ],
  },
  'うし': {
    mnemonic: '「憂（う）し」→ 嫌でたまらない・つらい・情けない（自分や世の中への恨めしさ）',
    coreImage: '現実が思い通りにならず心が晴れず「つらい・嫌だ」',
    relations: [
      { word: 'つらし', kind: '類義語', note: '相手の仕打ち冷たくてつらい（対人中心）' },
      { word: 'わびし', kind: '類義語', note: '気落ちしてやりきれない・みじめだ' },
      { word: 'めでたし', kind: '対義語', note: '素晴らしく幸福だ' },
    ],
    examples: [
      {
        excerpt: '世の中はただかくのみこそと思ひ知れば、さらにうきことも嘆かじ。',
        targetForm: 'うきことも',
        source: '随筆文例',
        contextMeaning: 'つらく嫌なことも',
        fullTranslation: 'この世の中はただこのようにはかないものだと悟ってみれば、少しもつらく嫌なことを嘆くまい。',
      },
    ],
  },
  'つらし': {
    mnemonic: '自分の心「うし」、相手の態度が冷たくて「つらし」！（薄情だ・冷淡だ・恨めしい）',
    coreImage: '期待している相手の仕打ちが冷たくて苦しい',
    relations: [
      { word: 'うし', kind: '類義語', note: 'つらい・嫌だ（自分の内面の苦しみ中心）' },
      { word: 'あさし', kind: '類義語', note: '情愛が薄く冷たい' },
    ],
    examples: [
      {
        excerpt: '待てども待てども御文だに来ぬこそ、あまりにつらき御心なれ。',
        targetForm: 'つらき',
        source: '和歌物語文例',
        contextMeaning: '薄情な・冷淡で恨めしい',
        fullTranslation: '待っても待ってもお手紙さえ来ないことこそ、あまりに冷淡で恨めしいお心であることよ。',
      },
    ],
  },
  'はかなし': {
    mnemonic: '「果（は）か（目当て・確かさ）無し」→ ①もろく消えやすい ②頼りない ③ちょっとした',
    coreImage: 'しっかりした手応えがなく、頼りなく消えてしまいそう',
    relations: [
      { word: 'あだなり', kind: '類義語', note: '誠意がなく移ろいやすい・むなしい' },
      { word: 'たのもし', kind: '対義語', note: '頼りになる・しっかりしている' },
    ],
    examples: [
      {
        excerpt: '人の世の露よりもはかなきものとは知りながら、なほ別れは惜しかりけり。',
        targetForm: 'はかなき',
        source: '随筆文例',
        contextMeaning: 'もろく消えやすい・無常な',
        fullTranslation: '人の命が朝露よりももろく消えやすいものだとは知りながらも、やはり別れは惜しまれるものだ。',
      },
    ],
  },
  'あさまし': {
    mnemonic: '呆（あき）れて「朝増（あさま）し」！→ 驚いて呆れるほどだ・ひどい・情けない',
    coreImage: '想像を絶する出来事に「なんということだ」と唖然と驚く',
    relations: [
      { word: 'あやし', kind: '類義語', note: '不可解で納得がいかない' },
      { word: 'ゆゆし', kind: '類義語', note: '忌まわしいほどひどい・並外れている' },
    ],
    examples: [
      {
        excerpt: '宝物を盗み取りて逃げ去りぬと聞きて、人々みなあさましと思ひあへり。',
        targetForm: 'あさましと',
        source: '説話文例',
        contextMeaning: '呆れるほどひどい・驚くべきことだと',
        fullTranslation: '宝物を盗み取って逃げ去ったと聞いて、人々はみな呆れて驚嘆し合っていた。',
      },
    ],
  },
  'あやし': {
    mnemonic: '怪（あや）し → ①不思議だ・変だ ②身分が低い（卑しい）③見苦しい',
    coreImage: '普段見慣れた枠から外れていて「変だ・見すぼらしい」',
    relations: [
      { word: 'あさまし', kind: '類義語', note: '驚き呆れるほど異常だ' },
      { word: 'やんごとなし', kind: '対義語', note: '身分が極めて尊い' },
    ],
    examples: [
      {
        excerpt: 'あやしき柴の庵に、年老いたる翁ひとり住みけり。',
        targetForm: 'あやしき',
        source: '説話文例',
        contextMeaning: 'みすぼらしい・粗末な',
        fullTranslation: '粗末でみすぼらしい柴の庵に、年老いた老人がひとり住んでいた。',
      },
      {
        excerpt: '夜ふけて門を叩く音す。誰ならむと、いとあやしくおぼえて覗き見る。',
        targetForm: 'あやしく',
        source: '日記文例',
        contextMeaning: '不思議に・不審に',
        fullTranslation: '夜が更けて門を叩く音がする。誰だろうかととても不審に思って覗き見た。',
      },
    ],
  },
  'いみじ': {
    mnemonic: '元は「忌み嫌うほど」→ 程度が甚だしい！「とても素晴らしい」も「とてもひどい」も両方OK',
    coreImage: '良いにつけ悪いにつけ、通常の度合いを遥かに超えている',
    relations: [
      { word: 'いと', kind: '類義語', note: 'たいへん・とても（副詞）' },
      { word: 'ゆゆし', kind: '類義語', note: '善悪両面で並外れている' },
    ],
    examples: [
      {
        excerpt: 'この御笛の音こそ、世に類なきまでいみじけれと、皆感じ奉る。',
        targetForm: 'いみじけれ',
        source: '物語文例',
        contextMeaning: 'この上なく素晴らしい',
        fullTranslation: 'このお笛の音色こそ、世間に比べようもないほど素晴らしいと、みな感嘆申し上げる。',
      },
    ],
  },
  'ゆゆし': {
    mnemonic: '「忌（い）み忌（い）まし」の転 → ①忌まわしい・不吉だ ②恐れ多い ③並外れて立派だ',
    coreImage: '神仏に触れるほど恐ろしく尋常でない（不吉〜見事まで）',
    relations: [
      { word: 'いみじ', kind: '類義語', note: '並外れて甚だしい' },
      { word: 'あさまし', kind: '類義語', note: '驚き呆れるほどひどい' },
    ],
    examples: [
      {
        excerpt: '死にたる人のことを語るは、いとゆゆしきことなれば憚るべし。',
        targetForm: 'ゆゆしき',
        source: '随筆文例',
        contextMeaning: '不吉で忌まわしい',
        fullTranslation: '亡くなった人のことを語るのは、とても不吉で縁起の悪いことなので遠慮すべきだ。',
      },
    ],
  },
  'めでたし': {
    mnemonic: '「愛（め）で＋甚（いた）し」→ 褒め称えたくなるほど「素晴らしい・立派だ」',
    coreImage: '思わず褒め称えたくなる素晴らしさ・美しさ・見事さ',
    relations: [
      { word: 'をかし', kind: '類義語', note: '魅力があり趣深い' },
      { word: 'きよらなり', kind: '類義語', note: '気高く美しい' },
      { word: 'あさまし', kind: '対義語', note: '呆れるほど情けない' },
    ],
    examples: [
      {
        excerpt: '春のあけぼのの空の色こそ、またなくめでたきものなれ。',
        targetForm: 'めでたき',
        source: '随筆文例',
        contextMeaning: '素晴らしい・見事な',
        fullTranslation: '春の夜明けの空の色こそ、またとなく素晴らしいものである。',
      },
    ],
  },
  'やさし': {
    mnemonic: '「痩（や）せる」ほど気恥ずかしい！→ ①恥ずかしい・気後れする ②優美だ・上品だ（現代語の「親切」は稀！）',
    coreImage: '相手が立派すぎて自分が小さく恥ずかしくなるほど「優美・上品」',
    relations: [
      { word: 'はづかし', kind: '類義語', note: '「相手が立派で自分が恥ずかしい」の共通' },
      { word: 'なまめかし', kind: '類義語', note: '上品で色気がある・優雅だ' },
    ],
    examples: [
      {
        excerpt: '源氏の大将の歌の詠みざま、いとやさしく心にくしと世人褒め合へり。',
        targetForm: 'やさしく',
        source: '物語文例',
        contextMeaning: '優美で上品で',
        fullTranslation: '源氏の大将の和歌の詠みぶりは、とても優美で奥ゆかしいと世間の人々が褒め合っている。',
      },
    ],
  },
  'はづかし': {
    mnemonic: '古文の「恥ずかしい」は逆！相手があまりに「立派・優れている」からこちらが気後れする',
    coreImage: '相手が素晴らしすぎて、対する自分が気恥ずかしくなるほどだ',
    relations: [
      { word: 'やさし', kind: '類義語', note: '気恥ずかしいほど優美・立派だ' },
      { word: 'かたじけなし', kind: '類義語', note: '恐れ多い・もったいない' },
    ],
    examples: [
      {
        excerpt: 'いとやんごとなき御方々の並み居給へる前に参るは、いみじうはづかしき御有様なり。',
        targetForm: 'はづかしき',
        source: '枕草子系文例',
        contextMeaning: '気後れするほど立派な・優れた',
        fullTranslation: 'たいへん高貴なお方々が並んで座っていらっしゃる御前に参上するのは、とても気後れするほどご立派なご様子である。',
      },
    ],
  },
  'かたじけなし': {
    mnemonic: '「勿体無（もったいな）い・恐れ多い」→ 身の程に過ぎてありがたい！',
    coreImage: '自分の身分には過分で、恐れ多くもったいない気持ち',
    relations: [
      { word: 'かしこし', kind: '類義語', note: '恐れ多い・畏れ敬うべきだ' },
      { word: 'おそる', kind: '関連語', note: '恐縮する・怖がる' },
    ],
    examples: [
      {
        excerpt: '帝より賜りし御衣を押しいただきて、「まことにかたじけなき仰せかな」と涙を流す。',
        targetForm: 'かたじけなき',
        source: '歴史物語文例',
        contextMeaning: 'もったいない・恐れ多い',
        fullTranslation: '帝から賜ったお召し物を頭上に捧げて、「まことにもったいないお言葉だこと」と涙を流した。',
      },
    ],
  },
  'かしこし': {
    mnemonic: '「畏（かしこ）し」→ ①恐れ多い ②賢い・優れている ③うまくやる（うまく）',
    coreImage: '並外れた力や尊さに圧倒され「恐れ多い／素晴らしい」と感じる',
    relations: [
      { word: 'かたじけなし', kind: '類義語', note: 'もったいなく恐れ多い' },
      { word: 'おろかなり', kind: '対義語', note: '愚かだ・おろそかだ' },
    ],
    examples: [
      {
        excerpt: 'この翁は、山野の道をもかしこく知りて、迷ふことなかりけり。',
        targetForm: 'かしこく',
        source: '説話文例',
        contextMeaning: '巧みに・優れて（よく）',
        fullTranslation: 'この老人は山や野の道をもよく熟知していて、迷うことがなかった。',
      },
    ],
  },
  'おぼゆ': {
    mnemonic: '「思（おも）ほゆ」の変化！→ ①思われる（自然と浮かぶ）②似ている ③思い出される',
    coreImage: '意識して考えるのではなく、自然と心に浮かんでくる',
    relations: [
      { word: 'おもふ', kind: '類義語', note: '能動的に考える「思ふ」に対し自然発生の「おぼゆ」' },
      { word: 'しのぶ', kind: '類義語', note: '懐かしく思い出す' },
    ],
    examples: [
      {
        excerpt: '亡き母の面影にいとようおぼえ給へる姫君かなと、大納言は涙ぐみ給ふ。',
        targetForm: 'おぼえ',
        source: '源氏物語系文例',
        contextMeaning: '似て（似ていらっしゃる）',
        fullTranslation: '亡くなった母上の面影にとてもよく似ていらっしゃる姫君だなあと、大納言は涙ぐまれる。',
      },
    ],
  },
  'しのぶ': {
    mnemonic: '「忍（しの）ぶ」と「偲（しの）ぶ」→ ①こっそり隠す・我慢する ②懐かしく思い出す・恋しく慕う',
    coreImage: '心の奥に大切にとどめる（我慢して隠す／遠くを慕い思い出す）',
    relations: [
      { word: 'おぼゆ', kind: '類義語', note: '自然と心に思い浮かぶ' },
      { word: 'ながむ', kind: '関連語', note: '物思いに耽ってぼんやり見つめる' },
    ],
    examples: [
      {
        excerpt: '忍ぶれど色に出でにけりわが恋はものや思ふと人の問ふまで',
        targetForm: '忍ぶれど',
        source: '拾遺和歌集（平兼盛）',
        contextMeaning: '心に隠して我慢しているけれど',
        fullTranslation: '恋心をずっと隠してこらえているけれど顔に出てしまったようだ、私の恋は「物思いをしているのか」と人が尋ねるほどに。',
      },
    ],
  },
  'ながむ': {
    mnemonic: '「長（なが）見」→ 物思いに耽ってぼんやり遠くを見つめる（嘆きながら詠む・眺む）',
    coreImage: 'ため息をつきながら、長い間ぼんやりと外を見つめて物思いに耽る',
    relations: [
      { word: 'しのぶ', kind: '関連語', note: '恋しく思い出して慕う' },
      { word: 'おもふ', kind: '類義語', note: '恋慕する・思案する' },
    ],
    examples: [
      {
        excerpt: '花の色は移りにけりないたづらにわが身世にふるながめせしまに',
        targetForm: 'ながめ',
        source: '古今和歌集（小野小町）',
        contextMeaning: '物思いに耽ってぼんやり見つめること（と長雨）',
        fullTranslation: '桜の花の色は虚しく色褪せてしまったことよ、わが身がこの世で年を重ねて長雨をぼんやり物思いに耽って見つめている間に。',
      },
    ],
  },
  'いたづらなり': {
    mnemonic: '「徒（いたづら）に」→ 悪戯ではない！「無駄だ・何もしないでぼんやり・むなしい」',
    coreImage: '何の役にも立たず空っぽのまま時間が過ぎる（無駄・むなしい）',
    relations: [
      { word: 'はかなし', kind: '類義語', note: 'むなしく頼りない' },
      { word: 'あだなり', kind: '類義語', note: 'むなしい・移ろいやすい' },
    ],
    examples: [
      {
        excerpt: '若き日をただいたづらに過ごしては、老いて後に必ず悔ゆるべし。',
        targetForm: 'いたづらに',
        source: '教訓文例',
        contextMeaning: '無駄に・何もせずむなしく',
        fullTranslation: '若い日々をただ無為に無駄に過ごしてしまっては、年老いてから必ず後悔するに違いない。',
      },
    ],
  },
  'つれづれなり': {
    mnemonic: '「連れ連れ」→ することがなく手持ち無沙汰だ・所在なく寂しい',
    coreImage: '時間がぽっかり空いて何もすることがなく、静かに退屈・寂しい',
    relations: [
      { word: 'さうざうし', kind: '類義語', note: '物足りなく寂しい' },
      { word: 'あはただし', kind: '対義語', note: '落ち着かず慌ただしい' },
    ],
    examples: [
      {
        excerpt: 'つれづれなるままに、日暮らし、硯に向かひて、心にうつりゆくよしなしごとを、そこはかとなく書きつくれば……',
        targetForm: 'つれづれなる',
        source: '徒然草（序段）',
        contextMeaning: '手持ち無沙汰で退屈な・することがなく時間を持て余す',
        fullTranslation: '特にすることもなく手持ち無沙汰なのに任せて、一日中硯に向かい、心に浮かんでは消えていくとりとめのないことを書き綴っていると……',
      },
    ],
  },
  'さうざうし': {
    mnemonic: '「寂（さび）し」の音便！→ 物足りない・あるべきものがなくて寂しい',
    coreImage: 'いつもあった存在や華やかさが欠けて物足りなく感じる',
    relations: [
      { word: 'つれづれなり', kind: '類義語', note: '手持ち無沙汰で寂しい' },
      { word: 'にぎははし', kind: '対義語', note: '活気があって賑やかだ' },
    ],
    examples: [
      {
        excerpt: 'いつも来たる客の今日は見えぬこそ、いとさうざうしけれ。',
        targetForm: 'さうざうしけれ',
        source: '随筆文例',
        contextMeaning: '物足りなく寂しい',
        fullTranslation: 'いつもやって来る客人が今日は姿を見せないのこそ、とても物足りなく寂しいことだ。',
      },
    ],
  },
  'すさまじ': {
    mnemonic: '「凄（すさま）じ」＝寒い・興ざめだ！→ ①興ざめだ・場違いだ ②荒涼として寂しい',
    coreImage: '期待が外れて冷え冷えと白けてしまう（興ざめだ・殺風景だ）',
    relations: [
      { word: 'つきづきし', kind: '対義語', note: 'しっくり似合ってふさわしい' },
      { word: 'をかし', kind: '対義語', note: '趣があって素敵だ' },
    ],
    examples: [
      {
        excerpt: 'すさまじきもの。昼吠ゆる犬。春の網代。三四月の紅梅の衣。',
        targetForm: 'すさまじき',
        source: '枕草子',
        contextMeaning: '興ざめなもの・季節外れで白けるもの',
        fullTranslation: '興ざめで場違いなもの。昼間に吠える犬、春になった後の網代、陰暦三四月に着る紅梅の着物。',
      },
    ],
  },
  'つきづきし': {
    mnemonic: '「付き＋付きし」＝ぴったりくっつく！→ 似つかわしい・ふさわしい・調和している',
    coreImage: 'その場や人にぴったり似合って違和感がない',
    relations: [
      { word: 'すさまじ', kind: '対義語', note: '場違いで興ざめだ' },
      { word: 'びんなし', kind: '対義語', note: '不都合だ・ふさわしくない' },
    ],
    examples: [
      {
        excerpt: '秋の夜の虫の声に、横笛の音色の添ひたるは、いとつきづきしくおぼゆ。',
        targetForm: 'つきづきしく',
        source: '随筆文例',
        contextMeaning: 'よく似つかわしく・ふさわしく',
        fullTranslation: '秋の夜の虫の声に、横笛の音色が寄り添っているのは、とても調和してふさわしく思われる。',
      },
    ],
  },
  'こころにくし': {
    mnemonic: '「心が憎いほど見事」→ 奥ゆかしい・上品で見事だ・興味をそそられる',
    coreImage: 'すべてを見せず奥に深い教養を感じさせ、心を惹きつける',
    relations: [
      { word: 'ゆかし', kind: '類義語', note: 'もっと知りたいと心惹かれる' },
      { word: 'こころづきなし', kind: '対義語', note: '気にくわない・興ざめだ' },
    ],
    examples: [
      {
        excerpt: '御簾の内より、ほのかに薫物の香りの漂ひ出でたる、いとこころにくし。',
        targetForm: 'こころにくし',
        source: '枕草子系文例',
        contextMeaning: '奥ゆかしく上品だ',
        fullTranslation: '御簾の内側からほのかに香の薫りが漂い出ているのは、とても奥ゆかしく素敵だ。',
      },
    ],
  },
  'こころづきなし': {
    mnemonic: '「心が付き＋無し」＝心にピタッと付かない！→ 気にくわない・不愉快だ・興ざめだ',
    coreImage: 'どうにも好感が持てず、生理的にしっくりこない',
    relations: [
      { word: 'こころにくし', kind: '対義語', note: '奥ゆかしく心惹かれる' },
      { word: 'にくし', kind: '類義語', note: '気にくわない・憎らしい' },
    ],
    examples: [
      {
        excerpt: '言葉多くて自慢のみする人は、聞くもこころづきなきものなり。',
        targetForm: 'こころづきなき',
        source: '随筆文例',
        contextMeaning: '気にくわない・不快な',
        fullTranslation: '口数が多くて自慢ばかりする人は、聞いているだけでも気にくわないものである。',
      },
    ],
  },
  'くちをし': {
    mnemonic: '「口惜（くちを）し」→ 残念だ・物足りない・情けない',
    coreImage: '期待していたのに届かず「ああ残念、情けない」と悔やむ',
    relations: [
      { word: 'ねたし', kind: '類義語', note: '悔しい・しゃくだ' },
      { word: '本意なし', kind: '類義語', note: '不本意だ・残念だ' },
      { word: 'あたらし', kind: '関連語', note: 'もったいない・惜しい' },
    ],
    examples: [
      {
        excerpt: '折角ここまで参りたれど、御留守なりけるこそ、いと口惜しけれ。',
        targetForm: '口惜しけれ',
        source: '物語文例',
        contextMeaning: 'とても残念だ・心残りだ',
        fullTranslation: 'せっかくここまで参上したのに、お留守であったことこそ、とても残念でならない。',
      },
    ],
  },
  'あたらし': {
    mnemonic: '「惜（あたら）し」（新しい、ではない！）→ もったいない・惜しい！（例：あたら夜）',
    coreImage: 'せっかくの良い価値あるものが失われそうで「もったいない・惜しい」',
    relations: [
      { word: 'くちをし', kind: '類義語', note: '残念だ・惜しい' },
      { word: 'めざまし', kind: '関連語', note: '驚くほど素晴らしい・目に余る' },
    ],
    examples: [
      {
        excerpt: 'かばかり才ある人の、山里に埋もれて過ぐすこそ、いとあたらしけれ。',
        targetForm: 'あたらしけれ',
        source: '説話文例',
        contextMeaning: 'もったいない・惜しい',
        fullTranslation: 'これほど優れた才能のある人が、山里に埋もれて暮らしているのこそ、とてももったいないことだ。',
      },
    ],
  },
  'めざまし': {
    mnemonic: '「目覚（めざ）まし」→ 目が覚めるほど驚いた！①心外だ・気に入らない ②驚くほど素晴らしい',
    coreImage: '文字通り目が覚めるほどの強いショックを受ける（賛否両面あり）',
    relations: [
      { word: 'あさまし', kind: '類義語', note: '驚き呆れる' },
      { word: 'いみじ', kind: '類義語', note: '善悪両面で並外れている' },
    ],
    examples: [
      {
        excerpt: '身の程も知らず高き位を望むとは、めざましき振る舞ひかな。',
        targetForm: 'めざましき',
        source: '物語文例',
        contextMeaning: '心外な・目に余る・しゃくな',
        fullTranslation: '自分の身分もわきまえず高い位を望むとは、目に余る心外な振る舞いであることよ。',
      },
    ],
  },
  'ねたし': {
    mnemonic: '「妬（ねた）し」→ 妬ましい・悔しい・しゃくだ（自分の不覚を悔やむ時にも使う）',
    coreImage: '他人と比べて、あるいは自分の失敗に対して「くそっ、悔しい」と感じる',
    relations: [
      { word: 'くちをし', kind: '類義語', note: '残念で悔しい' },
      { word: 'めざまし', kind: '類義語', note: 'しゃくに障る・心外だ' },
    ],
    examples: [
      {
        excerpt: 'あと一歩のところにて逃げられぬること、いとねたけれ。',
        targetForm: 'ねたけれ',
        source: '説話文例',
        contextMeaning: 'とても悔しい・しゃくだ',
        fullTranslation: 'あと一歩というところで逃げられてしまったことこそ、とても悔しい。',
      },
    ],
  },
  'おぼつかなし': {
    mnemonic: '「おぼつか」はぼんやり→ ①はっきりしない・気がかりだ ②待ち遠しい（不審だ）',
    coreImage: '霧がかかったように先や正体が見えず、心もとなく気がかり',
    relations: [
      { word: 'さだかなり', kind: '対義語', note: 'はっきりしている・確かだ' },
      { word: 'あきらかなり', kind: '対義語', note: '明瞭ではっきりしている' },
      { word: 'ゆかし', kind: '関連語', note: 'わからなくて知りたく思う' },
    ],
    examples: [
      {
        excerpt: '明日は京を発つと聞きしが、その後音沙汰なきはいとおぼつかなし。',
        targetForm: 'おぼつかなし',
        source: '日記文例',
        contextMeaning: '気がかりだ・不安だ',
        fullTranslation: '明日は都を出発すると聞いたのに、その後何の連絡もないのはとても気がかりで不安だ。',
      },
    ],
  },
  'たのもし': {
    mnemonic: '「頼（たの）もし」→ 頼りになる・安心できる・将来が有望だ',
    coreImage: 'しっかりと支えになってくれそうで安心感がある',
    relations: [
      { word: 'はかなし', kind: '対義語', note: '頼りなくもろい' },
      { word: 'おぼつかなし', kind: '対義語', note: '心もとなく不安だ' },
    ],
    examples: [
      {
        excerpt: 'この若君、幼けれど気性すこぶる賢く、行末たのもしう見ゆ。',
        targetForm: 'たのもしう',
        source: '歴史物語文例',
        contextMeaning: '将来が頼もしく・有望に',
        fullTranslation: 'この若君は幼いけれども気性がたいへん賢く、将来がとても有望で頼もしく見える。',
      },
    ],
  },
  'わりなし': {
    mnemonic: '「理（わり＝道理）無し」→ ①道理に合わない・無茶だ ②どうしようもない ③耐え難く切ない',
    coreImage: '理屈や道理で割り切ることができないほど窮している・切ない',
    relations: [
      { word: 'すべなし', kind: '類義語', note: 'どうしようもなく途方に暮れる' },
      { word: 'あいなし', kind: '類義語', note: '理由がわからない・つまらない' },
    ],
    examples: [
      {
        excerpt: '夜もすがら雪降り積もりて帰るべき道もなし。わりなきこと限りなし。',
        targetForm: 'わりなき',
        source: '旅日記文例',
        contextMeaning: 'どうしようもない・途方に暮れるような',
        fullTranslation: '一晩中雪が降り積もって帰るための道もない。どうしようもないことこの上ない。',
      },
    ],
  },
  'すべなし': {
    mnemonic: '「術（すべ＝方法）無し」→ 手段がない・どうしようもない',
    coreImage: '打つ手が完全に尽きて途方に暮れている状態',
    relations: [
      { word: 'わりなし', kind: '類義語', note: 'どうしようもない・仕方ない' },
      { word: 'せんかたなし', kind: '類義語', note: 'なすすべがない' },
    ],
    examples: [
      {
        excerpt: '舟の舵折れて沖へ流されぬ。今はいとすべなしとて皆祈り合へり。',
        targetForm: 'すべなし',
        source: '物語文例',
        contextMeaning: 'どうしようもない・打つ手がない',
        fullTranslation: '船の舵が折れて沖へ流されてしまった。今はもうどうしようもないと言って皆で神仏に祈り合った。',
      },
    ],
  },
  'よしなし': {
    mnemonic: '「由（よし＝理由・方法・手立て）無し」→ 理由がない・つまらない・甲斐がない',
    coreImage: '確かな理由や拠り所（よし）がなく、取り留めがない',
    relations: [
      { word: 'あぢきなし', kind: '類義語', note: 'つまらない・やりきれない' },
      { word: 'いたづらなり', kind: '類義語', note: '無益だ・むなしい' },
    ],
    examples: [
      {
        excerpt: '心にうつりゆくよしなしごとを、そこはかとなく書きつくれば……',
        targetForm: 'よしなしごと',
        source: '徒然草',
        contextMeaning: 'とりとめのないこと・たわいないこと',
        fullTranslation: '心に次々と浮かんでは移りゆく、とりとめのないたわいないことをあてもなく書き綴っていると……',
      },
    ],
  },
  'きよらなり': {
    mnemonic: '「清（きよ）＋ら（最上級）」→ この上なく気品があって美しい！（「きよげなり」より格上）',
    coreImage: '一点の曇りもなく最高級の気高さ・端麗さを湛えている',
    relations: [
      { word: 'きよげなり', kind: '類義語', note: '「きよらなり」は最高級、「きよげなり」は小綺麗・上品な美' },
      { word: 'うつくし', kind: '関連語', note: '「うつくし」は小さくてかわいらしい' },
    ],
    examples: [
      {
        excerpt: '光る君と世に呼ばるる御姿、まことにきよらに眩きばかりなり。',
        targetForm: 'きよらに',
        source: '源氏物語系文例',
        contextMeaning: 'この上なく気品があり美しく',
        fullTranslation: '光る君と世間で呼ばれるお姿は、まことにこの上なく気高く美しく、まばゆいほどである。',
      },
    ],
  },
  'きよげなり': {
    mnemonic: '「清＋げなり（〜そうだ）」→ 小綺麗で上品だ・さっぱりして美しい',
    coreImage: '気品ある端正さ（「きよらなり」に次ぐ上品な美しさ）',
    relations: [
      { word: 'きよらなり', kind: '類義語', note: 'より格上の「最高に気高く美しい」' },
      { word: 'あてなり', kind: '類義語', note: '上品だ・高貴だ' },
    ],
    examples: [
      {
        excerpt: '住み荒らしたる宿なれど、庭の遣水はきよげに澄みたり。',
        targetForm: 'きよげに',
        source: '物語文例',
        contextMeaning: '小綺麗に・澄んで美しく',
        fullTranslation: '住み荒らされた家ではあるが、庭の遣水はさっぱりと綺麗に澄みきっている。',
      },
    ],
  },
  'なまめかし': {
    mnemonic: '色っぽいではない！「生（なま）＝みずみずしい」→ 上品で優雅だ・みずみずしく風雅だ',
    coreImage: '若々しくみずみずしい品の良さ・しっとりと洗練された優雅さ',
    relations: [
      { word: 'やさし', kind: '類義語', note: '優美で上品だ' },
      { word: 'あてなり', kind: '類義語', note: '高貴で上品だ' },
    ],
    examples: [
      {
        excerpt: '薄紅の梅の花に雪の少し降りかかりたる、いとなまめかしく見ゆ。',
        targetForm: 'なまめかしく',
        source: '枕草子系文例',
        contextMeaning: '上品で優美に・みずみずしく風雅に',
        fullTranslation: '薄紅色の梅の花に雪が少し降りかかっているのは、とても上品で優雅に見える。',
      },
    ],
  },
  'あだなり': {
    mnemonic: '「徒（あだ）なり」＝実（み）がない！→ ①むなしい・はかない ②浮気だ・不実だ',
    coreImage: '中身や誠実さが伴わず、うつろいやすく儚い',
    relations: [
      { word: 'まめなり', kind: '対義語', note: '誠実だ・真面目だ・実直だ' },
      { word: 'はかなし', kind: '類義語', note: 'もろく消えやすい' },
    ],
    examples: [
      {
        excerpt: '世の中に絶えて桜のなかりせば春の心はのどけからまし……あだなる花と思へども。',
        targetForm: 'あだなる',
        source: '和歌文例',
        contextMeaning: '散りやすくはかない',
        fullTranslation: 'すぐに散ってしまうはかない花だとは思うけれど。',
      },
    ],
  },
  'まめなり': {
    mnemonic: '「忠実（まめ）なり」→ 真面目だ・誠実だ・実用的だ（対義語は「あだなり」）',
    coreImage: '軽薄さがなく、中身がぎっしり詰まって誠実・実直なさま',
    relations: [
      { word: 'あだなり', kind: '対義語', note: '浮気っぽい・むなしい' },
      { word: 'すずろなり', kind: '対義語', note: 'あてどなく落ち着かない' },
    ],
    examples: [
      {
        excerpt: 'この男、世の常の遊びを好まず、いとまめに朝夕仕へ奉る。',
        targetForm: 'まめに',
        source: '物語文例',
        contextMeaning: '真面目に・誠実に',
        fullTranslation: 'この男は世間並みの遊びを好まず、とても真面目に誠実にお仕え申し上げた。',
      },
    ],
  },
  'すずろなり': {
    mnemonic: '「そぞろなり」と同じ！理由もあてもなく「むやみだ・なんとなく・思いがけない」',
    coreImage: 'これといった原因や目的もないのに、自然に心がそわそわ動く',
    relations: [
      { word: 'そぞろなり', kind: '類義語', note: '同根語。なんとなく・むやみに' },
      { word: 'まめなり', kind: '対義語', note: '実直で目的・筋道がある' },
    ],
    examples: [
      {
        excerpt: '春の風吹く夕暮れには、すずろに旅に出でまほしくおぼゆ。',
        targetForm: 'すずろに',
        source: '随筆文例',
        contextMeaning: 'なんとなく・わけもなくむしょうに',
        fullTranslation: '春の風が吹く夕暮れには、わけもなくむしょうに旅に出たいように思われる。',
      },
    ],
  },
  'つとめて': {
    mnemonic: '「夙（つと）めて」＝「朝早く起きる」！→ ①早朝・翌朝 ②一生懸命に',
    coreImage: '夜が明けたばかりの「早朝・翌日の朝」',
    relations: [
      { word: 'あした', kind: '類義語', note: '朝・翌朝' },
      { word: 'よべ', kind: '対義語', note: '昨夜・昨日の夜' },
      { word: 'ゆふべ', kind: '対義語', note: '夕方・晩' },
    ],
    examples: [
      {
        excerpt: 'つとめて起きたれば、庭の草に白露しとどに置きたり。',
        targetForm: 'つとめて',
        source: '日記文例',
        contextMeaning: '朝早く・翌朝早く',
        fullTranslation: '朝早く起きてみると、庭の草に白露がしっとりと降りていた。',
      },
    ],
  },
  'やがて': {
    mnemonic: '「即（やが）て」＝時間を置かず「すぐに・そのまま」！（「しばらくして」は罠！）',
    coreImage: '間を挟まず「ただちに・そのまま引き続いて」',
    relations: [
      { word: 'たちまち', kind: '類義語', note: 'すぐに・たちどころに' },
      { word: 'かつ', kind: '関連語', note: '一方で・すぐに' },
    ],
    examples: [
      {
        excerpt: '都を出でて三日といふ日に、やがて病に臥し給ひぬ。',
        targetForm: 'やがて',
        source: '物語文例',
        contextMeaning: 'そのまま・すぐに',
        fullTranslation: '都を出て三日目という日に、そのまま（すぐに）病に伏せってしまわれた。',
      },
    ],
  },
  'さらに': {
    mnemonic: '下に打消（ず・じ・なし）が来たら「さらに〜ず」＝「少しも〜ない・決して〜ない」！',
    coreImage: '（否定とセットで）まったく・少しも〜ない／（肯定なら）改めて・いっそう',
    relations: [
      { word: 'つゆ', kind: '類義語', note: '（打消を伴って）少しも〜ない' },
      { word: 'をさをさ', kind: '類義語', note: '（打消を伴って）めったに〜ない' },
      { word: 'いとど', kind: '類義語', note: '（肯定文）いっそう・ますます' },
    ],
    examples: [
      {
        excerpt: 'いかに尋ね問へども、さらに知らずとのみ答ふ。',
        targetForm: 'さらに',
        source: '説話文例',
        contextMeaning: '少しも・まったく（〜ない）',
        fullTranslation: 'どんなに尋ね問うても、少しも知らないとばかり答える。',
      },
    ],
  },
  'つゆ': {
    mnemonic: '露一滴ほども→下に打消を伴って「少しも〜ない・まったく〜ない」',
    coreImage: '朝露のようにごくわずかな量 → 「露ほども〜ない」',
    relations: [
      { word: 'さらに', kind: '類義語', note: '少しも〜ない' },
      { word: 'をさをさ', kind: '類義語', note: 'ほとんど〜ない' },
    ],
    examples: [
      {
        excerpt: 'かく恐ろしき嵐の中なれど、かの童はつゆ恐るる気色なし。',
        targetForm: 'つゆ',
        source: '物語文例',
        contextMeaning: '少しも・まったく（〜ない）',
        fullTranslation: 'こんなに恐ろしい嵐の中であるのに、その子供は少しも怖がる様子がない。',
      },
    ],
  },
  'をさをさ': {
    mnemonic: '「長々（をさをさ）」＝「ほとんど〜ない・めったに〜ない」（下に打消！）',
    coreImage: '（打消を伴って）まずほとんど〜ない・めったに〜ない',
    relations: [
      { word: 'つゆ', kind: '類義語', note: '少しも〜ない' },
      { word: 'さらに', kind: '類義語', note: 'まったく〜ない' },
    ],
    examples: [
      {
        excerpt: 'この頃病がちにて、外へもをさをさ出で給はず。',
        targetForm: 'をさをさ',
        source: '源氏物語系文例',
        contextMeaning: 'めったに・ほとんど（〜ない）',
        fullTranslation: 'この頃は病気がちで、外出もめったになさらない。',
      },
    ],
  },
  'ゆめ': {
    mnemonic: '夢ではない！「斎（ゆ）め」＝慎んで！下に禁止（な・べからず）で「決して〜するな」',
    coreImage: '神事のように厳かに「決して〜するな（禁止）」',
    relations: [
      { word: 'あなかしこ', kind: '類義語', note: '決して〜するな・くれぐれも' },
      { word: 'かまへて', kind: '類義語', note: '決して〜するな／ぜひとも' },
    ],
    examples: [
      {
        excerpt: 'この文をば他人にゆめ見すなと、固く口止めし給ひけり。',
        targetForm: 'ゆめ',
        source: '物語文例',
        contextMeaning: '決して（〜するな）',
        fullTranslation: 'この手紙を他人には決して見せるなと、固く口止めをなさった。',
      },
    ],
  },
  'なかなか': {
    mnemonic: '「中中（なかなか）」＝中途半端！→ ①かえって・むしろ ②かえって〜しない・とても〜ない',
    coreImage: '期待と逆になって「かえって」／中途半端で「とても〜ない」',
    relations: [
      { word: 'むしろ', kind: '類義語', note: 'かえって・いっそ' },
      { word: 'いとど', kind: '関連語', note: 'いっそう・ますます' },
    ],
    examples: [
      {
        excerpt: 'なまじひに少し見ゆるこそ、なかなか心惑ふこと多けれ。',
        targetForm: 'なかなか',
        source: '随筆文例',
        contextMeaning: 'かえって・むしろ',
        fullTranslation: '中途半端に少しだけ見えるのこそ、かえって心が乱れ惑うことが多いものだ。',
      },
    ],
  },
  'おほかた': {
    mnemonic: '「大（おほ）方」＝全体・一般的なこと → ①だいたい・一般的に ②（打消と）まったく〜ない',
    coreImage: '全体を見渡して「だいたい・普通」／（否定と）「まったく〜ない」',
    relations: [
      { word: 'すべて', kind: '類義語', note: 'およそ・まったく' },
      { word: 'さらに', kind: '類義語', note: '（打消と）まったく〜ない' },
    ],
    examples: [
      {
        excerpt: 'おほかた、この世のことばみな定めなきものなり。',
        targetForm: 'おほかた',
        source: '随筆文例',
        contextMeaning: 'だいたい・一般的に言って',
        fullTranslation: '一般的に言って、この世のことはすべて定まりのないはかないものである。',
      },
    ],
  },
  'せめて': {
    mnemonic: '「迫（せ）めて」＝ぎりぎりまで迫って！→ ①強いて・無理に ②ひどく・たいそう',
    coreImage: '余裕がなく「ぎりぎりまで押し迫って・無理に・どうしても」',
    relations: [
      { word: 'あながちに', kind: '類義語', note: '無理やり・むやみに' },
      { word: 'いとど', kind: '関連語', note: 'いっそう・ますます' },
    ],
    examples: [
      {
        excerpt: 'せめて問ひ給へば、隠しかねて遂に事実を語り出しぬ。',
        targetForm: 'せめて',
        source: '物語文例',
        contextMeaning: '強いて・しきりに・無理に',
        fullTranslation: '強いてお尋ねになるので、隠しきれずについに本当のことを語り出した。',
      },
    ],
  },
  'いとど': {
    mnemonic: '「いと＋ぞ」＝「いよいよ・ますます・いっそう」',
    coreImage: 'もともとそうである上に、さらに度合いが積み増しされる',
    relations: [
      { word: 'いよいよ', kind: '類義語', note: 'ますます・さらに' },
      { word: 'さらに', kind: '類義語', note: '（肯定文）いっそう・改めて' },
    ],
    examples: [
      {
        excerpt: '雨の降る日は、鐘の音もいとどあはれに聞こゆ。',
        targetForm: 'いとど',
        source: '随筆文例',
        contextMeaning: 'いっそう・ますます',
        fullTranslation: '雨の降る日は、お寺の鐘の音もいっそうしみじみと趣深く聞こえる。',
      },
    ],
  },
  'まゐる': {
    mnemonic: '「参る」＝目上の場所へ行く・差し上げる・（尊敬）召し上がる！',
    coreImage: '身分の高い方のもとへ向かう（謙譲：参上する・差し上げる／尊敬：召し上がる）',
    relations: [
      { word: 'まかる', kind: '対義語', note: '目上の所から退出する・下る' },
      { word: 'たてまつる', kind: '類義語', note: '差し上げる（謙譲）・お乗りになる（尊敬）' },
    ],
    examples: [
      {
        excerpt: '明け暮れ御前にまゐりて、琵琶を弾き給ふ。',
        targetForm: 'まゐりて',
        source: '源氏物語系文例',
        contextMeaning: '参上して・お伺いして（謙譲）',
        fullTranslation: '朝晩お前にお伺いして、琵琶をお弾きになる。',
      },
    ],
  },
  'まかる': {
    mnemonic: '「罷（まか）る」＝「まゐる」の逆！貴人の所から「退出する・帰る」',
    coreImage: '高貴な方の御前・都から下がって退出していく',
    relations: [
      { word: 'まゐる', kind: '対義語', note: '貴人のもとへ参上する' },
      { word: 'いづ', kind: '類義語', note: '外へ出る' },
    ],
    examples: [
      {
        excerpt: '夜いたう更けぬれば、内裏よりまかり出でぬ。',
        targetForm: 'まかり出でぬ',
        source: '日記文例',
        contextMeaning: '退出した・下がって帰った',
        fullTranslation: '夜がひどく更けてしまったので、宮中から退出した。',
      },
    ],
  },
  'きこゆ': {
    mnemonic: '「聞こゆ」＝本来「自然に聞こえる・思われる」、敬語では「申し上げる（言ふ・す の謙譲）」',
    coreImage: '目上の人の耳に自然と届くように「申し上げる」',
    relations: [
      { word: 'たてまつる', kind: '類義語', note: '謙譲「差し上げる・〜申し上げる」' },
      { word: 'のたまふ', kind: '対義語', note: '尊敬「おっしゃる」' },
    ],
    examples: [
      {
        excerpt: '御返りをば、明日の朝にきこえさせ給へと申し置きて帰りぬ。',
        targetForm: 'きこえ',
        source: '物語文例',
        contextMeaning: '申し上げ（お便りし）',
        fullTranslation: 'お返事は明日の朝にお手紙で申し上げなさいと言い残して帰った。',
      },
    ],
  },
  'おぼしめす': {
    mnemonic: '最高敬語！「お思いになる・お考えになる」（動詞「思ふ」の二重・最高尊敬）',
    coreImage: '天皇や最高位の人物が「心にお思いあそばす」',
    relations: [
      { word: 'おぼす', kind: '類義語', note: '尊敬「お思いになる」' },
      { word: 'おぼゆ', kind: '関連語', note: '自然と心に思われる' },
    ],
    examples: [
      {
        excerpt: '帝はこの歌をことのほかめでたくおぼしめして、禄を賜ひけり。',
        targetForm: 'おぼしめして',
        source: '歌物語文例',
        contextMeaning: 'お思いになって（最高敬語）',
        fullTranslation: '帝はこの和歌をとりわけ素晴らしいとお思いあそばして、ご褒美を下さった。',
      },
    ],
  },
  'けはひ': {
    mnemonic: '「気配（けはひ）」＝目に見えぬ「雰囲気・様子・気配」',
    coreImage: '姿そのものではなく、周囲に漂う空気・雰囲気',
    relations: [
      { word: 'ありさま', kind: '類義語', note: '目に見える具体的な様子・状況' },
      { word: 'もてなし', kind: '関連語', note: '振る舞い・応対の仕方' },
    ],
    examples: [
      {
        excerpt: '闇の中なれど、衣擦れの音と香の匂ひに、高貴なる人のけはひ著し。',
        targetForm: 'けはひ',
        source: '物語文例',
        contextMeaning: '雰囲気・気配',
        fullTranslation: '闇の中であるけれど、衣擦れの音とお香の香りによって、高貴なお方らしい気配がはっきりしている。',
      },
    ],
  },
  'ありさま': {
    mnemonic: '「有り様」＝あるがままの「様子・状態・暮らしぶり」',
    coreImage: '実際にそこに在る具体的な状態や境遇',
    relations: [
      { word: 'けはひ', kind: '類義語', note: '周囲に漂う雰囲気・気配' },
      { word: 'ふるまひ', kind: '類義語', note: '言動・立ち居振る舞い' },
    ],
    examples: [
      {
        excerpt: '都を離れて住む山里のありさま、いともの寂しけれど心澄む。',
        targetForm: 'ありさま',
        source: '紀行文例',
        contextMeaning: '様子・有様',
        fullTranslation: '都を離れて暮らす山里の様子は、たいそうもの寂しいけれども心が澄みわたる。',
      },
    ],
  },
  'かひ': {
    mnemonic: '「甲斐（かひ）」＝努力しただけの「効き目・価値・やりがい」',
    coreImage: '行動のあとに残る確かな手応え・価値',
    relations: [
      { word: 'しるし', kind: '類義語', note: '（祈り・努力の）効き目・ご利益・証拠' },
      { word: 'いたづらなり', kind: '対義語', note: '何の甲斐もなく無駄だ' },
    ],
    examples: [
      {
        excerpt: 'かくまで心を尽くして祈り奉りしに、つゆのかひもなきこそ悲しけれ。',
        targetForm: 'かひも',
        source: '物語文例',
        contextMeaning: '効き目・甲斐も',
        fullTranslation: 'これほどまで心を尽くしてお祈り申し上げたのに、少しの効き目（甲斐）もないのこそ悲しい。',
      },
    ],
  },
  'しるし': {
    mnemonic: '「験・印（しるし）」＝①効き目・ご利益 ②証拠・目印 ③前兆',
    coreImage: '目に見てはっきりとわかる「効き目」や「印」',
    relations: [
      { word: 'かひ', kind: '類義語', note: '努力した効果・やりがい' },
      { word: 'ことわり', kind: '関連語', note: '道理・当然の理由' },
    ],
    examples: [
      {
        excerpt: '薬師に祈願せしかば、三日にして病癒ゆるしるしあらはれぬ。',
        targetForm: 'しるし',
        source: '説話文例',
        contextMeaning: '効き目・ご利益',
        fullTranslation: '薬師如来に祈願したところ、三日ほどで病気が治る効き目（ご利益）が現れた。',
      },
    ],
  },
  'ことわり': {
    mnemonic: '「事＋割り」＝物事の筋道を割り出す！→ 道理・もっともなこと・当然',
    coreImage: '筋が通っていて「なるほど当然だ・もっともだ」と納得できる道理',
    relations: [
      { word: 'わりなし', kind: '対義語', note: '道理に合わない・無茶だ' },
      { word: 'ためし', kind: '関連語', note: '先例・例' },
    ],
    examples: [
      {
        excerpt: '親を思ひて泣くは人の情けなれば、まことにことわりなり。',
        targetForm: 'ことわりなり',
        source: '説話文例',
        contextMeaning: '当然だ・もっともなことだ',
        fullTranslation: '親を思って泣くのは人間の自然な情愛なのだから、まことに当然のことである。',
      },
    ],
  },
  'ためし': {
    mnemonic: '「例（ためし）」＝（良い・悪いの）先例・前例・例',
    coreImage: '過去にあって今の手本や比較対象となる出来事・先例',
    relations: [
      { word: 'ことわり', kind: '関連語', note: '道理・当然' },
      { word: 'よし', kind: '関連語', note: '理由・手立て' },
    ],
    examples: [
      {
        excerpt: 'かかる不思議は、昔の物語にもためしなきことかなと皆驚きぬ。',
        targetForm: 'ためし',
        source: '歴史物語文例',
        contextMeaning: '先例・前例',
        fullTranslation: 'このような不思議な出来事は、昔の物語にも前例のないことだなあとみな驚いた。',
      },
    ],
  },
  'うつつ': {
    mnemonic: '「現（うつつ）」＝夢の反対！「現実・正気」（夢うつつ＝夢と現実）',
    coreImage: '夢ではなく、実際に目が覚めている確かな現実',
    relations: [
      { word: 'ゆめ', kind: '対義語', note: '眠りの中で見る夢・はかないもの' },
      { word: 'うつつなし', kind: '関連語', note: '正気を失っている' },
    ],
    examples: [
      {
        excerpt: '夢かとも思ひわかれず、まことのうつつとは思ほえぬまで嬉し。',
        targetForm: 'うつつと',
        source: '日記文例',
        contextMeaning: '現実とは',
        fullTranslation: '夢かとも見分けがつかず、本当の現実とは思えないほどに嬉しい。',
      },
    ],
  },
  'よもすがら': {
    mnemonic: '「夜もすがら」＝「一晩中」！対義語「ひねもす（一日中）」とセットで覚えよう',
    coreImage: '夜が始まってから朝まで途切れることなくずっと',
    relations: [
      { word: 'ひねもす', kind: '対義語', note: '一日中・朝から晩までずっと' },
      { word: 'あけぼの', kind: '関連語', note: '夜がほのかに明ける頃' },
    ],
    examples: [
      {
        excerpt: '秋の月の清きを眺めて、よもすがら歌を詠み明かしけり。',
        targetForm: 'よもすがら',
        source: '歌物語文例',
        contextMeaning: '一晩中・夜通し',
        fullTranslation: '秋の清らかな月を眺めて、一晩中和歌を詠みながら夜を明かした。',
      },
    ],
  },
  'あやしう': {
    mnemonic: '「あやし」のウ音便！→ 不思議にも・妙に・みすぼらしく',
    coreImage: '不思議に／普段と違って奇妙に',
    relations: [
      { word: 'あやし', kind: '類義語', note: '終止形「あやし」の音便形' },
    ],
    examples: [
      {
        excerpt: 'この頃あやしう胸騒ぎのし侍るは、何事のあらむとするにか。',
        targetForm: 'あやしう',
        source: '物語文例',
        contextMeaning: '不思議にも・妙に',
        fullTranslation: 'この頃妙に胸騒ぎがいたしますのは、何事が起きようとしているのでしょうか。',
      },
    ],
  },
};
