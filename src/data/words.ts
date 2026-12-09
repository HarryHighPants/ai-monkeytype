/**
 * The classic Monkeytype "English 200" word pool — the exact 200-word set
 * used on standard 15-second speed tests.
 */
export const ENGLISH_200: string[] = [
  'the', 'be', 'of', 'and', 'a', 'to', 'in', 'he', 'have', 'it',
  'that', 'for', 'they', 'with', 'as', 'not', 'on', 'she', 'at', 'by',
  'this', 'we', 'you', 'do', 'but', 'from', 'or', 'which', 'one', 'would',
  'all', 'will', 'there', 'say', 'who', 'make', 'when', 'can', 'more', 'if',
  'no', 'man', 'out', 'other', 'so', 'what', 'time', 'up', 'go', 'about',
  'than', 'into', 'could', 'state', 'only', 'new', 'year', 'some', 'take', 'come',
  'these', 'know', 'see', 'use', 'get', 'like', 'then', 'first', 'any', 'work',
  'now', 'may', 'such', 'give', 'over', 'think', 'most', 'even', 'find', 'day',
  'also', 'after', 'way', 'many', 'must', 'look', 'before', 'great', 'back', 'through',
  'long', 'where', 'much', 'should', 'well', 'people', 'down', 'own', 'just', 'because',
  'good', 'each', 'those', 'feel', 'seem', 'how', 'high', 'too', 'place', 'little',
  'world', 'very', 'still', 'nation', 'hand', 'old', 'life', 'tell', 'write', 'become',
  'here', 'show', 'house', 'both', 'between', 'need', 'mean', 'call', 'develop', 'under',
  'last', 'right', 'move', 'thing', 'general', 'school', 'never', 'same', 'another', 'begin',
  'while', 'number', 'part', 'turn', 'real', 'leave', 'might', 'want', 'point', 'form',
  'off', 'child', 'few', 'small', 'since', 'against', 'ask', 'late', 'home', 'interest',
  'large', 'person', 'end', 'open', 'public', 'follow', 'during', 'present', 'without', 'again',
  'hold', 'govern', 'around', 'possible', 'head', 'consider', 'word', 'program', 'problem', 'however',
  'lead', 'system', 'set', 'order', 'eye', 'plan', 'run', 'keep', 'face', 'fact',
  'group', 'play', 'stand', 'increase', 'early', 'course', 'change', 'help', 'line', 'possible',
];

// Deduplicate while preserving order
const UNIQUE_ENGLISH_200 = Array.from(new Set(ENGLISH_200));

/**
 * Extended common English words (high-frequency transfer to Monkeytype 15s)
 * used by the automated drill engine to pack specific weak bigrams & keys.
 */
export const ENGLISH_DRILL_POOL: string[] = Array.from(
  new Set([
    ...UNIQUE_ENGLISH_200,
    'always', 'almost', 'already', 'although', 'among', 'answer', 'appear', 'area', 'asked', 'away',
    'become', 'began', 'behind', 'believe', 'below', 'better', 'beyond', 'black', 'blood', 'board',
    'body', 'book', 'bring', 'brought', 'build', 'built', 'business', 'called', 'came', 'cannot',
    'care', 'carry', 'case', 'cause', 'center', 'certain', 'chance', 'check', 'children', 'city',
    'class', 'clear', 'close', 'cold', 'color', 'coming', 'common', 'company', 'complete', 'control',
    'could', 'country', 'couple', 'cover', 'create', 'dark', 'data', 'dead', 'deal', 'death',
    'decide', 'deep', 'defense', 'degree', 'describe', 'design', 'despite', 'detail', 'determine', 'different',
    'difficult', 'direct', 'doing', 'done', 'door', 'doubt', 'draw', 'dream', 'drive', 'drop',
    'earth', 'east', 'easy', 'economy', 'edge', 'effect', 'effort', 'eight', 'either', 'else',
    'energy', 'enough', 'enter', 'entire', 'especially', 'evening', 'event', 'ever', 'every', 'everyone',
    'everything', 'evidence', 'exactly', 'example', 'expect', 'experience', 'explain', 'extra', 'fall', 'family',
    'far', 'fast', 'father', 'fear', 'federal', 'feeling', 'field', 'fight', 'figure', 'fill',
    'final', 'finally', 'financial', 'fine', 'finger', 'finish', 'fire', 'firm', 'five', 'floor',
    'focus', 'food', 'foot', 'force', 'foreign', 'forget', 'forward', 'found', 'four', 'free',
    'friend', 'front', 'full', 'fund', 'future', 'game', 'garden', 'gave', 'getting', 'girl',
    'given', 'glass', 'global', 'going', 'gone', 'green', 'ground', 'grow', 'growth', 'guess',
    'hair', 'half', 'hall', 'happen', 'happy', 'hard', 'having', 'health', 'hear', 'heard',
    'heart', 'heat', 'heavy', 'held', 'herself', 'himself', 'history', 'hope', 'hospital', 'hotel',
    'hour', 'huge', 'human', 'hundred', 'idea', 'identify', 'image', 'imagine', 'impact', 'important',
    'improve', 'include', 'including', 'indeed', 'indicate', 'individual', 'industry', 'information', 'inside', 'instead',
    'into', 'involve', 'issue', 'item', 'itself', 'join', 'keep', 'kept', 'kill', 'kind',
    'kitchen', 'knew', 'known', 'land', 'language', 'later', 'laugh', 'learn', 'least', 'left',
    'legal', 'less', 'letter', 'level', 'light', 'likely', 'list', 'listen', 'live', 'local',
    'longer', 'looking', 'lose', 'loss', 'love', 'machine', 'main', 'maintain', 'major', 'making',
    'manage', 'manager', 'market', 'matter', 'maybe', 'measure', 'media', 'medical', 'meet', 'meeting',
    'member', 'memory', 'mention', 'message', 'method', 'middle', 'military', 'million', 'mind', 'minute',
    'miss', 'modern', 'moment', 'money', 'month', 'morning', 'mother', 'mouth', 'movement', 'movie',
    'music', 'myself', 'name', 'national', 'natural', 'nature', 'near', 'nearly', 'necessary', 'network',
    'news', 'next', 'nice', 'night', 'none', 'north', 'note', 'nothing', 'notice', 'occur',
    'offer', 'office', 'officer', 'official', 'often', 'once', 'onto', 'operation', 'opportunity', 'option',
    'organization', 'others', 'outside', 'owner', 'page', 'pain', 'paint', 'paper', 'parent', 'park',
    'particular', 'partner', 'party', 'pass', 'past', 'patient', 'pattern', 'peace', 'perform', 'perhaps',
    'period', 'personal', 'phone', 'physical', 'pick', 'picture', 'piece', 'plant', 'player', 'please',
    'policy', 'political', 'poor', 'popular', 'position', 'positive', 'power', 'practice', 'prepare', 'pressure',
    'pretty', 'prevent', 'price', 'private', 'probably', 'process', 'produce', 'product', 'production', 'professional',
    'project', 'property', 'protect', 'prove', 'provide', 'pull', 'purpose', 'push', 'quality', 'question',
    'quick', 'quickly', 'quite', 'race', 'radio', 'raise', 'range', 'rate', 'rather', 'reach',
    'read', 'ready', 'reality', 'realize', 'really', 'reason', 'receive', 'recent', 'recently', 'recognize',
    'record', 'reduce', 'reflect', 'region', 'relate', 'relationship', 'remain', 'remember', 'remove', 'report',
    'represent', 'require', 'research', 'resource', 'respond', 'response', 'rest', 'result', 'return', 'reveal',
    'rich', 'right', 'rise', 'risk', 'road', 'rock', 'role', 'room', 'rule', 'safe',
    'said', 'save', 'scene', 'science', 'score', 'screen', 'search', 'season', 'seat', 'second',
    'section', 'security', 'seek', 'sell', 'send', 'senior', 'sense', 'series', 'serious', 'serve',
    'service', 'seven', 'several', 'shake', 'share', 'short', 'shot', 'shoulder', 'side', 'sign',
    'significant', 'similar', 'simple', 'simply', 'single', 'sister', 'site', 'situation', 'size', 'skill',
    'skin', 'sleep', 'slightly', 'slow', 'smile', 'social', 'society', 'soldier', 'somebody', 'someone',
    'something', 'sometimes', 'song', 'soon', 'sort', 'sound', 'source', 'south', 'space', 'speak',
    'special', 'specific', 'speech', 'spend', 'spirit', 'sport', 'spring', 'staff', 'stage', 'standard',
    'star', 'start', 'statement', 'station', 'stay', 'step', 'stock', 'stop', 'store', 'story',
    'strategy', 'street', 'strong', 'structure', 'student', 'study', 'stuff', 'style', 'subject', 'success',
    'suddenly', 'suffer', 'suggest', 'summer', 'support', 'sure', 'surface', 'table', 'talk', 'task',
    'teach', 'teacher', 'team', 'technology', 'television', 'tend', 'term', 'test', 'thank', 'their',
    'them', 'themselves', 'theory', 'therefore', 'third', 'thought', 'thousand', 'threat', 'three', 'throw',
    'thus', 'today', 'together', 'tonight', 'total', 'tough', 'toward', 'town', 'trade', 'traditional',
    'training', 'travel', 'treat', 'treatment', 'tree', 'trial', 'trip', 'trouble', 'true', 'truth',
    'trying', 'type', 'understand', 'unit', 'until', 'upon', 'usually', 'value', 'various', 'view',
    'visit', 'voice', 'wait', 'walk', 'wall', 'watch', 'water', 'weapon', 'wear', 'week',
    'weight', 'west', 'western', 'whatever', 'whether', 'white', 'whole', 'whom', 'whose', 'wide',
    'wife', 'window', 'wish', 'within', 'woman', 'wonder', 'word', 'worker', 'working', 'worry',
    'worth', 'wrong', 'yard', 'yeah', 'young', 'yourself',
  ])
);

/**
 * Generates a list of random words from English 200 without immediate repeats.
 */
export function generateStandardWords(count = 70): string[] {
  const result: string[] = [];
  let prev = '';
  for (let i = 0; i < count; i++) {
    let pick = UNIQUE_ENGLISH_200[Math.floor(Math.random() * UNIQUE_ENGLISH_200.length)];
    while (pick === prev) {
      pick = UNIQUE_ENGLISH_200[Math.floor(Math.random() * UNIQUE_ENGLISH_200.length)];
    }
    result.push(pick);
    prev = pick;
  }
  return result;
}

/**
 * Expands an AI-generated drill list into a full 70-word 15s sprint buffer
 * so even 200+ WPM typists never run out of words during a 15-second run.
 */
export function expandDrillWords(drillWords: string[], targetCount = 75): string[] {
  const cleaned = drillWords
    .map((w) => w.trim().toLowerCase().replace(/[^a-z'-]/g, ''))
    .filter((w) => w.length > 0);

  if (cleaned.length === 0) {
    return generateStandardWords(targetCount);
  }

  const out: string[] = [];
  let idx = 0;
  let prev = '';
  while (out.length < targetCount) {
    const candidate =
      idx < cleaned.length
        ? cleaned[idx]
        : cleaned[Math.floor(Math.random() * cleaned.length)];
    idx++;
    if (candidate === prev && cleaned.length > 1) {
      continue;
    }
    out.push(candidate);
    prev = candidate;
  }
  return out;
}
