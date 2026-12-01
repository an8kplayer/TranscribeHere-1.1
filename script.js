let timerInterval = null;

// Set this to the deployed Cloudflare Worker URL to enable AI verification.
const AI_VERIFICATION_ENDPOINT = "https://transcribehere-ai-verifier.anandkumar54321678.workers.dev";

// ---------- GUI & FONT SIZE CONTROLS ----------
function changeGuiSize(factor) {
    let currentSize = parseFloat(localStorage.getItem("guiSize") || "1");
    currentSize *= factor;
    currentSize = Math.max(0.5, Math.min(2, currentSize));
    localStorage.setItem("guiSize", String(currentSize));
    applyGuiSize();
}

function resetGuiSize() {
    localStorage.setItem("guiSize", "1");
    applyGuiSize();
}

function applyGuiSize() {
    const size = Math.max(0.5, Math.min(2, parseFloat(localStorage.getItem("guiSize") || "1")));
    document.documentElement.style.setProperty("--gui-scale", String(size));
}

function changeFontSize(factor) {
    let currentSize = parseFloat(localStorage.getItem("fontSize") || "18");
    currentSize *= factor;
    currentSize = Math.max(10, Math.min(40, currentSize));
    localStorage.setItem("fontSize", String(currentSize));
    applyFontSize();
}

function applyFontSize() {
    const size = Math.max(10, Math.min(40, parseFloat(localStorage.getItem("fontSize") || "18")));
    document.documentElement.style.setProperty("--base-font-size", `${size}px`);
}

// ---------- SSC-STYLE TEXT EVALUATION ----------
// SSC-style assessment. Word alignment remains non-linear so an omission or
// addition does not shift every later word. Only full-stop errors are assessed
// as punctuation mistakes; other punctuation differences are ignored.

function normalizeSpace(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
}

function tokenize(text) {
    const normalized = normalizeSpace(text);
    return normalized ? normalized.split(" ") : [];
}

function stripIgnoredPunctuation(word) {
    // User-requested practice behavior: commas and semicolons do not count.
    return String(word || "").replace(/[,;]/g, "");
}

function wordCore(word) {
    return stripIgnoredPunctuation(word).replace(/^[^\p{L}\p{N}’'-]+|[^\p{L}\p{N}’'.-]+$/gu, "");
}

const SPELLING_VARIANT_GROUPS = [
    ["color", "colour"], ["colors", "colours"], ["colored", "coloured"], ["coloring", "colouring"],
    ["favorite", "favourite"], ["favorites", "favourites"], ["favor", "favour"], ["favors", "favours"],
    ["honor", "honour"], ["honors", "honours"], ["honored", "honoured"], ["honoring", "honouring"],
    ["humor", "humour"], ["humors", "humours"], ["behavior", "behaviour"], ["behaviors", "behaviours"],
    ["flavor", "flavour"], ["flavors", "flavours"], ["labor", "labour"], ["labors", "labours"],
    ["neighbor", "neighbour"], ["neighbors", "neighbours"], ["rumor", "rumour"], ["rumors", "rumours"],
    ["splendor", "splendour"], ["vigor", "vigour"], ["endeavor", "endeavour"], ["endeavors", "endeavours"],
    ["harbor", "harbour"], ["harbors", "harbours"], ["ardor", "ardour"], ["candor", "candour"], ["clamor", "clamour"],
    ["organize", "organise"], ["organizes", "organises"], ["organized", "organised"], ["organizing", "organising"], ["organization", "organisation"], ["organizations", "organisations"],
    ["analyse", "analyze"], ["analyses", "analyzes"], ["analysed", "analyzed"], ["analysing", "analyzing"],
    ["emphasise", "emphasize"], ["emphasises", "emphasizes"], ["emphasised", "emphasized"], ["emphasising", "emphasizing"],
    ["specialise", "specialize"], ["specialises", "specializes"], ["specialised", "specialized"], ["specialising", "specializing"],
    ["centralise", "centralize"], ["centralises", "centralizes"], ["centralised", "centralized"], ["centralising", "centralizing"],
    ["maximise", "maximize"], ["maximises", "maximizes"], ["maximised", "maximized"], ["maximising", "maximizing"],
    ["minimise", "minimize"], ["minimises", "minimizes"], ["minimised", "minimized"], ["minimising", "minimizing"],
    ["utilise", "utilize"], ["utilises", "utilizes"], ["utilised", "utilized"], ["utilising", "utilizing"],
    ["apologise", "apologize"], ["apologises", "apologizes"], ["apologised", "apologized"], ["apologising", "apologizing"],
    ["authorise", "authorize"], ["authorises", "authorizes"], ["authorised", "authorized"], ["authorising", "authorizing"],
    ["criticise", "criticize"], ["criticises", "criticizes"], ["criticised", "criticized"], ["criticising", "criticizing"],
    ["normalise", "normalize"], ["normalises", "normalizes"], ["normalised", "normalized"], ["normalising", "normalizing"],
    ["realize", "realise"], ["realizes", "realises"], ["realized", "realised"], ["realizing", "realising"],
    ["recognize", "recognise"], ["recognizes", "recognises"], ["recognized", "recognised"], ["recognizing", "recognising"],
    ["centre", "center"], ["centres", "centers"], ["centred", "centered"], ["centring", "centering"],
    ["metre", "meter"], ["metres", "meters"], ["litre", "liter"], ["litres", "liters"],
    ["fibre", "fiber"], ["fibres", "fibers"], ["calibre", "caliber"], ["sombre", "somber"],
    ["theatre", "theater"], ["theatres", "theaters"], ["grey", "gray"], ["greyer", "grayer"], ["greyest", "grayest"],
    ["defence", "defense"], ["offence", "offense"], ["licence", "license"], ["dialogue", "dialog"], ["catalogue", "catalog"],
    ["traveller", "traveler"], ["travellers", "travelers"], ["travelled", "traveled"], ["travelling", "traveling"],
    ["cancelled", "canceled"], ["cancelling", "canceling"], ["labelled", "labeled"], ["labelling", "labeling"],
    ["modelling", "modeling"], ["modelled", "modeled"], ["marvellous", "marvelous"], ["jewellery", "jewelry"], ["mould", "mold"],
    ["encyclopaedia", "encyclopedia"], ["anaemia", "anemia"], ["paediatric", "pediatric"], ["manoeuvre", "maneuver"],
    ["foetus", "fetus"], ["oestrogen", "estrogen"], ["anaesthetic", "anesthetic"], ["orthopaedic", "orthopedic"], ["gynaecology", "gynecology"], ["haemoglobin", "hemoglobin"],
    ["programme", "program"], ["programmes", "programs"]
];
const SPELLING_VARIANT_LOOKUP = new Map();
for (const group of SPELLING_VARIANT_GROUPS) {
    const canonical = group[0];
    for (const form of group) SPELLING_VARIANT_LOOKUP.set(form, canonical);
}

function spellingEquivalentForm(value) {
    const lower = String(value || "").toLocaleLowerCase();
    return SPELLING_VARIANT_LOOKUP.get(lower) || lower;
}

function isHonourableForm(word) {
    const value = String(word || "").toLocaleLowerCase().replace(/[’]/gu, "'");
    return /^(?:honourable|honorable|hon'ble|hon\.)$/u.test(value);
}
function isHonDotAbbreviation(word) {
    const value = String(word || "").toLocaleLowerCase().replace(/[’]/gu, "'");
    return value === "hon.";
}


function isAbbreviationToken(word) {
    const core = String(word || "").toLocaleLowerCase();
    return /^(?:mr|mrs|ms|dr|prof|sr|jr|st|mt|vs|etc|e\.g|i\.e|no|vol|dept|govt|shri|smt)\.$/u.test(core);
}


const NUMBER_WORDS = new Map([
    ["zero", "0"], ["oh", "0"], ["one", "1"], ["two", "2"], ["three", "3"],
    ["four", "4"], ["five", "5"], ["six", "6"], ["seven", "7"], ["eight", "8"],
    ["nine", "9"], ["ten", "10"], ["eleven", "11"], ["twelve", "12"],
    ["thirteen", "13"], ["fourteen", "14"], ["fifteen", "15"], ["sixteen", "16"],
    ["seventeen", "17"], ["eighteen", "18"], ["nineteen", "19"], ["twenty", "20"],
    ["thirty", "30"], ["forty", "40"], ["fifty", "50"], ["sixty", "60"],
    ["seventy", "70"], ["eighty", "80"], ["ninety", "90"], ["hundred", "100"],
    ["thousand", "1000"], ["million", "1000000"]
]);

function canonicalNumericToken(word) {
    const core = wordCore(word).toLocaleLowerCase().replace(/,/g, "").replace(/[^\p{L}\p{N}]+$/gu, "");
    if (/^\d+(?:\.\d+)?$/u.test(core)) return String(Number(core));
    const direct = NUMBER_WORDS.get(core);
    if (direct !== undefined) return direct;
    if (/[-–—]/u.test(String(word || ""))) {
        const phraseValue = numberPhraseValue([word]);
        if (phraseValue !== null) return String(phraseValue);
    }
    return null;
}

function wordLetters(word) {
    // SSC expressly accepts these Honourable forms as equivalent.
    if (isHonourableForm(word)) return "honourable";
    // Punctuation is compared independently; words are case-insensitive.
    const rawCore = wordCore(word);
    const core = rawCore.replace(/[\p{P}\p{S}]/gu, "");
    if (!/[\p{L}\p{N}]/u.test(core)) return "";
    const numeric = canonicalNumericToken(word);
    return numeric !== null ? `#${numeric}` : spellingEquivalentForm(core);
}

function wordLettersExactCase(word) {
    // Used by alignment so capitalization differences remain visible to the
    // evaluator instead of being treated as a perfect match.
    return wordCore(word)
        .replace(/[’'.,!?;:"“”‘’()\[\]{}]/gu, "");
}

function hasAnyLetters(word) {
    return /[A-Za-zÀ-ÖØ-öø-ÿ]/u.test(wordCore(word));
}

function isAllCapsWord(word) {
    const core = wordCore(word);
    const letters = core.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/gu);
    return !!letters && letters.length > 0 && letters.every(ch => ch === ch.toUpperCase());
}

function isSentenceStart(originalWords, index) {
    if (index === 0) return true;
    const previous = stripIgnoredPunctuation(originalWords[index - 1]);
    if (isAbbreviationToken(previous) || isHonourableForm(previous)) return false;
    return /[.!?]["'’”»)]*$/u.test(previous);
}

function isLowercaseAtSentenceStart(original, typed, originalWords, index) {
    if (!isSentenceStart(originalWords, index)) return false;
    const expected = wordCore(original);
    const actual = wordCore(typed);
    if (!expected || !actual) return false;
    const expectedFirst = expected.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/u);
    const actualFirst = actual.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/u);
    return !!expectedFirst && !!actualFirst &&
        expectedFirst[0] === expectedFirst[0].toUpperCase() &&
        actualFirst[0] === actualFirst[0].toLowerCase() &&
        wordLetters(expected) === wordLetters(actual);
}

const COMMON_CAPITALIZED_WORDS = new Set((
    "government parliament president minister ministry department committee bill act law court country state nation society people public " +
    "today tomorrow yesterday monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december " +
    "english hindi british american indian national international central local general special important new first second third one two " +
    "the this that these those he she it they we i you his her their our my your " +
    "however therefore moreover furthermore consequently also but and or if when while because although after before during under over " +
    "education labour labor child children women men human social economic political financial official annual recent present current " +
    "governmental constitutional administrative judicial legislative executive public private common ordinary modern modern-day"
).split(/\s+/u));
const KNOWN_PROPER_NOUNS = new Set((
    "shyam bihar india delhi mumbai kolkata chennai london america united states united kingdom staff selection commission parliament house ministry of home affairs"
).split(/\s+/u));

function likelyProperNoun(original, index, originalWords) {
    const core = wordCore(original);
    if (!core || !/^[A-ZÀ-ÖØ-Þ]/u.test(core) || isAllCapsWord(core)) return false;
    if (isSentenceStart(originalWords, index)) return false;
    const lower = core.toLocaleLowerCase();
    if (KNOWN_PROPER_NOUNS.has(lower)) return true;

    // Infer an unfamiliar proper noun from a capitalised multi-word name in
    // the source passage, including names with connectors such as "of".
    const titleCase = value => !!value && /^[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]/u.test(value);
    const connectors = new Set(["of", "the", "and", "for", "de", "van", "von"]);
    let titleWords = 0;
    for (let offset = Math.max(0, index - 3); offset <= Math.min(originalWords.length - 1, index + 3); offset++) {
        if (offset === index || isSentenceStart(originalWords, offset)) continue;
        const nearby = wordCore(originalWords[offset]);
        if (titleCase(nearby)) titleWords++;
        else if (!connectors.has(nearby.toLocaleLowerCase()) && Math.abs(offset - index) === 1) return false;
    }
    if (titleWords >= 1) return true;
    // Avoid false positives for ordinary title-cased words such as
    // "Government", while still recognising unfamiliar single-word names.
    return !COMMON_CAPITALIZED_WORDS.has(lower);
}

function singularPluralEquivalent(a, b) {
    const x = wordLetters(a);
    const y = wordLetters(b);
    if (!x || !y || x === y) return false;

    const variants = new Set();
    function addPlural(base) {
        variants.add(base + "s");
        variants.add(base + "es");
        if (base.endsWith("y") && base.length > 1 && !/[aeiou]y$/i.test(base)) {
            variants.add(base.slice(0, -1) + "ies");
        }
    }
    addPlural(x);
    addPlural(y);
    return variants.has(x) || variants.has(y);
}

function levenshteinString(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    if (n > m) return levenshteinString(b, a);

    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;

    for (let i = 1; i <= m; i++) {
        curr[0] = i;
        for (let j = 1; j <= n; j++) {
            curr[j] = Math.min(
                curr[j - 1] + 1,
                prev[j] + 1,
                prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
        [prev, curr] = [curr, prev];
    }
    return prev[n];
}

function numberPhraseValue(tokens) {
    const small = new Map([["zero",0],["one",1],["two",2],["three",3],["four",4],["five",5],["six",6],["seven",7],["eight",8],["nine",9],["ten",10],["eleven",11],["twelve",12],["thirteen",13],["fourteen",14],["fifteen",15],["sixteen",16],["seventeen",17],["eighteen",18],["nineteen",19],["twenty",20],["thirty",30],["forty",40],["fifty",50],["sixty",60],["seventy",70],["eighty",80],["ninety",90]]);
    const words = tokens.flatMap(token => String(token || "").toLocaleLowerCase().split(/[-–—]/u))
        .map(token => token.replace(/[\p{P}\p{S}]/gu, ""))
        .filter(token => token && token !== "and");
    if (!words.length || words.length > 4 || words.some(word => !small.has(word) && !["hundred", "thousand", "million"].includes(word))) return null;
    const value = word => small.get(word);
    if (words.length === 1) return value(words[0]);
    if (words.length === 2) {
        const first = value(words[0]), second = value(words[1]);
        if (first >= 20 && second >= 1 && second <= 9) return first + second;
        if (first >= 1 && first <= 19 && ["hundred", "thousand", "million"].includes(words[1])) {
            return first * ({hundred:100, thousand:1000, million:1000000}[words[1]]);
        }
        return null;
    }
    if (words[1] === "hundred" && value(words[0]) >= 1 && value(words[0]) <= 19) {
        const remainder = words.slice(2);
        if (remainder.length === 1) {
            const tail = value(remainder[0]);
            return tail !== undefined && tail < 100 ? value(words[0]) * 100 + tail : null;
        }
        if (remainder.length === 2 && value(remainder[0]) >= 20 && value(remainder[1]) >= 1 && value(remainder[1]) <= 9) {
            return value(words[0]) * 100 + value(remainder[0]) + value(remainder[1]);
        }
        return null;
    }
    if (words[1] === "thousand" && value(words[0]) >= 1 && value(words[0]) <= 19 && words.length === 3) {
        const tail = value(words[2]);
        return tail !== undefined ? value(words[0]) * 1000 + tail : null;
    }
    return null;
}


// Non-linear word alignment: omissions/additions do not shift the rest of the
// passage. Number-word groups may also align to one numeric figure and vice versa.
function alignWords(originalWords, typedWords) {
    const m = originalWords.length;
    const n = typedWords.length;
    // For the UI comparison marks we need backtracking. Keep the matrix only
    // for the current passage; practice passages are normally <= 1000 words.
    // The scoring itself no longer depends on this matrix.
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    // Empty keys are standalone punctuation/symbol tokens. Give them unique
    // keys so they cannot accidentally align as identical words.
    const originalWordKeys = originalWords.map((word, index) => wordLetters(word) || `__NONWORD_ORIGINAL_${index}__`);
    const typedWordKeys = typedWords.map((word, index) => wordLetters(word) || `__NONWORD_TYPED_${index}__`);
    const originalNumericValues = originalWords.map(canonicalNumericToken);
    const typedNumericValues = typedWords.map(canonicalNumericToken);
    const originalPhraseValues = Array.from({ length: m + 1 }, () => ({}));
    const typedPhraseValues = Array.from({ length: n + 1 }, () => ({}));
    for (let end = 2; end <= m; end++) {
        for (let count = 2; count <= 4 && count <= end; count++) {
            const value = numberPhraseValue(originalWords.slice(end - count, end));
            if (value !== null) originalPhraseValues[end][count] = value;
        }
    }
    for (let end = 2; end <= n; end++) {
        for (let count = 2; count <= 4 && count <= end; count++) {
            const value = numberPhraseValue(typedWords.slice(end - count, end));
            if (value !== null) typedPhraseValues[end][count] = value;
        }
    }
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const a = originalWordKeys[i - 1];
            const b = typedWordKeys[j - 1];
            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + (a === b ? 0 : 1)
            );
            const originalNumber = originalNumericValues[i - 1];
            const typedNumber = typedNumericValues[j - 1];
            if (originalNumber !== null) {
                for (let count = 2; count <= 4 && j >= count; count++) {
                    if (typedPhraseValues[j][count] === Number(originalNumber)) {
                        dp[i][j] = Math.min(dp[i][j], dp[i - 1][j - count]);
                    }
                }
            }
            if (typedNumber !== null) {
                for (let count = 2; count <= 4 && i >= count; count++) {
                    if (originalPhraseValues[i][count] === Number(typedNumber)) {
                        dp[i][j] = Math.min(dp[i][j], dp[i - count][j - 1]);
                    }
                }
            }
        }
    }

    const pairs = [];
    let i = m, j = n;
    const originalMark = new Array(m).fill(false);
    const originalMarkType = new Array(m).fill(null);
    const typedMark = new Array(n).fill(false);

    while (i > 0 || j > 0) {
        let matchedNumberGroup = false;
        if (i > 0 && j > 1 && originalNumericValues[i - 1] !== null) {
            for (let count = Math.min(4, j); count >= 2; count--) {
                if (typedPhraseValues[j][count] === Number(originalNumericValues[i - 1]) &&
                    dp[i][j] === dp[i - 1][j - count]) {
                    pairs.push({ oi: i - 1, ti: j - count, ois: [i - 1], tis: Array.from({length: count}, (_, k) => j - count + k), type: "numberMatch" });
                    i--; j -= count; matchedNumberGroup = true; break;
                }
            }
        }
        if (!matchedNumberGroup && i > 1 && j > 0 && typedNumericValues[j - 1] !== null) {
            for (let count = Math.min(4, i); count >= 2; count--) {
                if (originalPhraseValues[i][count] === Number(typedNumericValues[j - 1]) &&
                    dp[i][j] === dp[i - count][j - 1]) {
                    pairs.push({ oi: i - count, ti: j - 1, ois: Array.from({length: count}, (_, k) => i - count + k), tis: [j - 1], type: "numberMatch" });
                    i -= count; j--; matchedNumberGroup = true; break;
                }
            }
        }
        if (matchedNumberGroup) continue;
        if (i > 0 && j > 0 &&
            originalWordKeys[i - 1] === typedWordKeys[j - 1] &&
            dp[i][j] === dp[i - 1][j - 1]) {
            pairs.push({ oi: i - 1, ti: j - 1, type: "match" });
            i--; j--;
        } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
            // On equal-cost paths, prefer a genuine omission/addition over
            // shifting a later correct word into a false substitution.
            pairs.push({ oi: i - 1, ti: null, type: "omission" });
            originalMark[i - 1] = true;
            originalMarkType[i - 1] = "omission";
            i--;
        } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
            pairs.push({ oi: null, ti: j - 1, type: "addition" });
            typedMark[j - 1] = true;
            j--;
        } else {
            pairs.push({ oi: i - 1, ti: j - 1, type: "substitution" });
            originalMark[i - 1] = true;
            originalMarkType[i - 1] = "substitution";
            typedMark[j - 1] = true;
            i--; j--;
        }
    }

    pairs.reverse();
    return { pairs, originalMark, originalMarkType, typedMark, distance: dp[m][n] };
}

function punctuationComparison(originalWords, typedWords, pairs) {
    let missingStops = 0;
    let addedStops = 0;
    const originalPunctuationMark = new Array(originalWords.length).fill(false);
    const typedPunctuationMark = new Array(typedWords.length).fill(false);
    const issues = [];

    // Full-stop characters are assessed, including abbreviation dots as
    // requested. The SSC-approved Honourable/Hon'ble/Hon. alternatives are
    // equivalent forms, so their abbreviation dot is not a separate error.
    const countAssessedDots = (token, index, allWords) => {
        // The dot in the SSC-approved "Hon." alternative is part of that
        // accepted abbreviation, not an independently assessed full stop.
        if (isHonourableForm(token)) return 0;
        const dots = (String(token || "").match(/\./gu) || []).length;
        const decimalPoints = (String(token || "").match(/(?<=\d)\.(?=\d)/gu) || []).length;
        return dots - decimalPoints;
    };

    for (const pair of pairs) {
        const originalIndices = pair.ois || (pair.oi === null ? [] : [pair.oi]);
        const typedIndices = pair.tis || (pair.ti === null ? [] : [pair.ti]);
        const originalToken = originalIndices.map(index => originalWords[index]).join(" ");
        const typedToken = typedIndices.map(index => typedWords[index]).join(" ");
        let expectedStops = originalIndices.reduce((total, index) => total + countAssessedDots(originalWords[index], index, originalWords), 0);
        let actualStops = typedIndices.reduce((total, index) => total + countAssessedDots(typedWords[index], index, typedWords), 0);
        // The dot in "Hon." is normally part of the accepted abbreviation.
        // If the other side has an explicit sentence-ending dot on the same
        // word, that dot is also serving as the sentence full stop.
        if (originalIndices.length === 1 && typedIndices.length === 1) {
            const originalTokenOne = originalWords[originalIndices[0]];
            const typedTokenOne = typedWords[typedIndices[0]];
            const originalHasDot = String(originalTokenOne).includes(".");
            const typedHasDot = String(typedTokenOne).includes(".");
            if (isHonDotAbbreviation(originalTokenOne) && typedHasDot) expectedStops = 1;
            if (isHonDotAbbreviation(typedTokenOne) && originalHasDot) actualStops = 1;
        }
        if (expectedStops === actualStops) continue;

        originalIndices.forEach(index => {
            if (countAssessedDots(originalWords[index], index, originalWords)) originalPunctuationMark[index] = true;
        });
        typedIndices.forEach(index => {
            if (countAssessedDots(typedWords[index], index, typedWords)) typedPunctuationMark[index] = true;
        });
        issues.push({ originalIndex: pair.oi, typedIndex: pair.ti, expectedStops, actualStops });
        if (expectedStops > actualStops) missingStops += expectedStops - actualStops;
        if (actualStops > expectedStops) addedStops += actualStops - expectedStops;
    }

    // One misplaced dot is not counted twice as both an omission and addition.
    const fullStopHalfMistakes = Math.max(missingStops, addedStops);
    return {
        halfMistakes: fullStopHalfMistakes,
        fullMistakes: 0,
        originalPunctuationMark,
        typedPunctuationMark,
        issues
    };
}

function classifySubstitution(original, typed, originalWords, index) {
    const expected = wordCore(original);
    const actual = wordCore(typed);
    const expectedLetters = wordLetters(original);
    const actualLetters = wordLetters(typed);

    if (!expectedLetters || !actualLetters) return { full: 2, half: 0 };
    // SSC treats words typed in all capitals as full mistakes when the
    // master passage does not require that all-capital form. Master emphasis
    // is not imposed on the candidate's otherwise normal transcription.
    if (isAllCapsWord(typed) && !isAllCapsWord(original)) return { full: 1, half: 0 };
    if (expectedLetters === actualLetters) {
        // Master-passage emphasis/capitalisation is not required in the
        // transcription. Only SSC-relevant lowercase sentence starts and
        // lowercase proper nouns are assessed.
        const actualCore = actual;
        const expectedFirst = expected.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/u)?.[0];
        const first = actualCore.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/u)?.[0];
        if (isSentenceStart(originalWords, index) && expectedFirst && expectedFirst === expectedFirst.toUpperCase() && first && first === first.toLowerCase()) {
            return { full: 0, half: 1 };
        }
        if (likelyProperNoun(expected, index, originalWords) && first && first === first.toLowerCase()) {
            return { full: 0, half: 1 };
        }
        return { full: 0, half: 0 };
    }

    // A wrong figure/number is a wrong-word substitution, not a spelling
    // difference. A substitution represents the omitted master word plus
    // the wrongly written word: two full mistakes.
    const expectedNumeric = canonicalNumericToken(original);
    const actualNumeric = canonicalNumericToken(typed);
    if (expectedNumeric !== null || actualNumeric !== null) {
        return { full: 2, half: 0 };
    }

    if (singularPluralEquivalent(original, typed)) {
        return { full: 0, half: 1 };
    }

    // A truncated/prefix-only word is an incomplete word, not a minor
    // spelling variation.
    if (expectedLetters.startsWith(actualLetters) && actualLetters.length < expectedLetters.length) {
        return { full: 1, half: 0 };
    }

    // Remaining small orthographic differences are spelling mistakes.
    const distance = levenshteinString(expectedLetters, actualLetters);
    const threshold = Math.max(expectedLetters.length, actualLetters.length) <= 5 ? 1 : 2;
    if (distance <= threshold) return { full: 0, half: 1 };

    return { full: 2, half: 0 };
}

function isPercentEquivalentExtra(pair, originalWords, typedWords, pairs) {
    const isPercentWord = token => /^(?:per|cent|percent)$/iu.test(String(token || "").replace(/[\p{P}\p{S}]/gu, ""));
    if (pair.type === "addition" && isPercentWord(typedWords[pair.ti])) {
        return pairs.some(p => p.type === "match" && p.oi !== null && p.ti !== null &&
            Math.abs(p.ti - pair.ti) <= 2 && /%/.test(originalWords[p.oi]));
    }
    if (pair.type === "omission" && isPercentWord(originalWords[pair.oi])) {
        return pairs.some(p => p.type === "match" && p.oi !== null && p.ti !== null &&
            Math.abs(p.oi - pair.oi) <= 2 && /%/.test(typedWords[p.ti]));
    }
    return false;
}

function isStandaloneAddedSymbol(token) {
    const value = String(token || "").trim();
    if (!value || /[\p{L}\p{N}]/u.test(value)) return false;
    // Treat standalone mathematical, currency, and typographic symbols as
    // additions. Ordinary punctuation-only differences remain ignored, while
    // a standalone full stop is handled by the half-mistake punctuation rule.
    return /[\p{S}@#$%&*+=<>/^~`\\|]/u.test(value);
}

function evaluateSSC(originalText, typedText) {
    const originalWords = tokenize(originalText);
    const typedWords = tokenize(typedText);

    if (!originalWords.length) {
        return {
            fullMistakes: 0, halfMistakes: 0, mistakes: 0,
            errorPercentage: 0, grossWPM: 0, netWPM: 0,
            originalWords, typedWords, ...alignWords([], typedWords)
        };
    }

    const alignment = alignWords(originalWords, typedWords);
    let fullMistakes = 0;
    let halfMistakes = 0;

    for (const pair of alignment.pairs) {
        if (pair.type === "omission" || pair.type === "addition") {
            const unmatched = pair.type === "omission"
                ? originalWords[pair.oi]
                : typedWords[pair.ti];
            if (pair.type === "addition" && isStandaloneAddedSymbol(unmatched)) {
                fullMistakes += 1;
            } else if (/[\p{L}\p{N}]/u.test(wordCore(unmatched)) &&
                !isPercentEquivalentExtra(pair, originalWords, typedWords, alignment.pairs)) {
                fullMistakes += 1;
            }
        } else if (pair.type === "match" || pair.type === "substitution") {
            const originalToken = originalWords[pair.oi];
            const typedToken = typedWords[pair.ti];
            if (pair.type === "substitution" && isStandaloneAddedSymbol(typedToken)) {
                // A typed standalone symbol is an addition even if alignment
                // pairs it against punctuation or another standalone symbol.
                fullMistakes += 1;
            } else if (pair.type === "substitution" && isStandaloneAddedSymbol(originalToken) &&
                !/[\p{L}\p{N}]/u.test(wordCore(typedToken))) {
                // SSC does not list omission of a symbol as a separate error.
            } else {
                const result = classifySubstitution(originalToken, typedToken, originalWords, pair.oi);
                fullMistakes += result.full;
                halfMistakes += result.half;
            }
        }
    }

    const originalWordMark = alignment.originalMark.map((marked, i) =>
        marked && /[\p{L}\p{N}]/u.test(wordCore(originalWords[i])));
    const typedWordMark = alignment.typedMark.map((marked, i) =>
        marked && (/[\p{L}\p{N}]/u.test(wordCore(typedWords[i])) || isStandaloneAddedSymbol(typedWords[i])));
    const punctuation = punctuationComparison(originalWords, typedWords, alignment.pairs);
    halfMistakes += punctuation.halfMistakes;
    fullMistakes += punctuation.fullMistakes;
    punctuation.originalPunctuationMark.forEach((marked, i) => {
        if (marked) alignment.originalMark[i] = true;
    });
    punctuation.typedPunctuationMark.forEach((marked, i) => {
        if (marked) alignment.typedMark[i] = true;
    });

    // SSC's published formula:
    // (Full mistakes + Half mistakes / 2) * 100 / master passage words.
    const mistakes = fullMistakes + (halfMistakes / 2);
    const masterWordCount = originalWords.filter(word => /[\p{L}\p{N}]/u.test(wordCore(word))).length;
    const errorPercentage = masterWordCount ? (mistakes * 100) / masterWordCount : 0;

    return {
        ...alignment,
        originalWords,
        typedWords,
        masterWordCount,
        fullMistakes,
        halfMistakes,
        originalWordMark,
        typedWordMark,
        originalPunctuationMark: punctuation.originalPunctuationMark,
        typedPunctuationMark: punctuation.typedPunctuationMark,
        punctuationIssues: punctuation.issues,
        punctuationHalfMistakes: punctuation.halfMistakes,
        punctuationFullMistakes: punctuation.fullMistakes,
        mistakes,
        errorPercentage: Number(errorPercentage.toFixed(2))
    };
}

// ---------- STORAGE HELPERS ----------
function readJSON(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const value = JSON.parse(raw);
        return value ?? fallback;
    } catch (e) {
        localStorage.removeItem(key);
        return fallback;
    }
}

function writeJSON(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (e) {
        alert("Storage is full. Please delete some saved passages/history and try again.");
        return false;
    }
}

function makeId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getExamState() {
    return readJSON("examState", null);
}

function saveExamState(state) {
    writeJSON("examState", state);
}

function createExamState() {
    const passage = normalizeSpace(document.getElementById("passageInput")?.value || "");
    const time = Number(document.getElementById("timeInput")?.value);

    if (!passage || !Number.isInteger(time) || time < 1 || time > 60) {
        alert("Enter a passage and a time between 1 and 60 minutes.");
        return false;
    }

    const now = Date.now();
    const state = {
        id: makeId("attempt"),
        passage,
        passageName: normalizeSpace(localStorage.getItem("currentPassageName") || ""),
        durationMinutes: time,
        startedAt: now,
        deadline: now + time * 60 * 1000,
        remainingMs: time * 60 * 1000,
        paused: false,
        typed: "",
        status: "active"
    };

    localStorage.setItem("currentPassage", passage);
    localStorage.setItem("currentTime", String(time));
    saveExamState(state);
    localStorage.removeItem("lastResult");
    return true;
}

// ---------- GLOBAL / PAGE INITIALIZATION ----------
window.addEventListener("load", function () {
    if (localStorage.getItem("darkMode") === "on") {
        document.body.classList.add("dark");
    }

    applyGuiSize();
    applyFontSize();

    const path = location.pathname;
    if (path.includes("index.html") || path.endsWith("/")) {
        loadSavedPassages();
        loadHistory();

        const selected = localStorage.getItem("selectedMatter");
        if (selected) {
            const box = document.getElementById("passageInput");
            if (box) box.value = selected;
            localStorage.removeItem("selectedMatter");
        }

        const passageBox = document.getElementById("passageInput");
        if (passageBox) {
            passageBox.addEventListener("input", () => {
                // Once a loaded passage is edited, its old name must not be
                // attached to the newly modified text.
                localStorage.removeItem("currentPassageName");
            });
        }
    }

    if (path.includes("exam.html")) startExam();
    if (path.includes("result.html")) showResult();
});

// ---------- HOME PAGE ----------
function savePassage() {
    const passage = normalizeSpace(document.getElementById("passageInput")?.value || "");
    if (!passage) {
        alert("Enter passage first");
        return;
    }

    const name = prompt("Enter a passage name:");
    if (name === null) return;

    const cleanName = normalizeSpace(name);
    if (!cleanName) {
        alert("Enter a passage name.");
        return;
    }

    const saved = readJSON("passages", []).map((item, index) =>
        typeof item === "string"
            ? { id: makeId(`legacy-${index}`), name: `Passage ${index + 1}`, text: item }
            : item
    );

    saved.push({
        id: makeId("passage"),
        name: cleanName,
        text: passage
    });

    if (writeJSON("passages", saved)) {
        localStorage.setItem("currentPassageName", cleanName);
        document.getElementById("passageInput").value = "";
        loadSavedPassages();
    }
}

function loadSavedPassages() {
    const raw = readJSON("passages", []);
    const saved = raw.map((item, index) =>
        typeof item === "string"
            ? { id: makeId(`legacy-${index}`), name: `Passage ${index + 1}`, text: item }
            : item
    );
    if (JSON.stringify(raw) !== JSON.stringify(saved)) writeJSON("passages", saved);

    const box = document.getElementById("savedPassages");
    if (!box) return;

    box.replaceChildren();

    saved.forEach((p, i) => {
        const row = document.createElement("div");
        row.style.cssText = "border:1px solid #ccc;padding:6px;margin:5px;border-radius:5px;";

        const select = document.createElement("button");
        select.type = "button";
        select.textContent = p.name || `Passage ${i + 1}`;
        select.style.cssText = "cursor:pointer;background:none;border:none;padding:0;font:inherit;text-align:left;";
        select.onclick = () => usePassage(i);

        const del = document.createElement("button");
        del.type = "button";
        del.textContent = "Delete";
        del.style.cssText = "float:right;background:red;color:white;border:none;padding:4px 8px;border-radius:4px;";
        del.onclick = () => deletePassage(i);

        row.appendChild(select);
        row.appendChild(del);
        box.appendChild(row);
    });
}

function usePassage(i) {
    const saved = readJSON("passages", []);
    const item = saved[i];
    if (!item) return;
    const text = typeof item === "string" ? item : item.text;
    const name = typeof item === "string" ? `Passage ${i + 1}` : (item.name || `Passage ${i + 1}`);
    const box = document.getElementById("passageInput");
    if (box) box.value = text || "";
    localStorage.setItem("currentPassageName", name);
}

function deletePassage(i) {
    if (!confirm("Delete this passage?")) return;
    const saved = readJSON("passages", []);
    saved.splice(i, 1);
    writeJSON("passages", saved);
    loadSavedPassages();
}

function startTest() {
    if (createExamState()) window.location.href = "exam.html";
}

function loadHistory() {
    const history = readJSON("history", []);
    const box = document.getElementById("history");
    if (!box) return;

    box.replaceChildren();

    history.slice().reverse().forEach(h => {
        const row = document.createElement("div");
        row.style.cssText = "border:1px solid #ccc;padding:6px;margin:5px;border-radius:5px;";

        const title = document.createElement("b");
        title.textContent = h.passageName || "Practice Attempt";

        const details = document.createElement("span");
        const timeTaken = Number(h.timeTaken);
        const timeText = Number.isFinite(timeTaken) && timeTaken >= 0
            ? `${timeTaken.toFixed(2)} min`
            : "-";
        details.textContent =
            ` | Accuracy: ${h.accuracy ?? "-"}% | Error: ${h.errorPercentage ?? "-"}% | WPM: ${h.netWPM ?? "-"} | Time: ${timeText} | Date: ${h.date || "-"}`;

        row.appendChild(title);
        row.appendChild(details);
        box.appendChild(row);
    });
}

// ---------- EXAM PAGE ----------
function startExam() {
    let state = getExamState();

    if (!state || state.status !== "active") {
        alert("No active test found.");
        window.location.href = "index.html";
        return;
    }

    const userInput = document.getElementById("userInput");
    const pauseBtn = document.getElementById("pauseBtn");
    if (!userInput) return;

    // Migrate an attempt created before pause support.
    if (typeof state.paused !== "boolean") state.paused = false;
    if (!Number.isFinite(state.remainingMs)) {
        state.remainingMs = Math.max(0, (state.deadline || Date.now()) - Date.now());
    }

    userInput.value = state.typed || "";
    userInput.disabled = state.paused;

    const persistTyped = () => {
        const current = getExamState();
        if (!current || current.id !== state.id || current.status !== "active" || current.paused) return;
        current.typed = userInput.value;
        saveExamState(current);
    };

    userInput.addEventListener("input", persistTyped);
    window.addEventListener("beforeunload", persistTyped);

    document.getElementById("submitBtn").onclick = () => submitExam();
    if (pauseBtn) pauseBtn.onclick = toggleExamPause;
    updatePauseButton();
    updateTimer();
    clearInterval(timerInterval);
    timerInterval = setInterval(updateTimer, 250);
}

function updatePauseButton() {
    const state = getExamState();
    const pauseBtn = document.getElementById("pauseBtn");
    if (!pauseBtn || !state) return;
    pauseBtn.textContent = state.paused ? "Resume Test" : "Pause Test";
    pauseBtn.setAttribute("aria-pressed", state.paused ? "true" : "false");
}

function toggleExamPause() {
    const state = getExamState();
    const userInput = document.getElementById("userInput");
    if (!state || state.status !== "active" || !userInput) return;

    if (state.paused) {
        // Resume using the saved remaining time; paused wall-clock time is ignored.
        state.deadline = Date.now() + Math.max(0, Number(state.remainingMs) || 0);
        state.paused = false;
        userInput.disabled = false;
        userInput.focus();
    } else {
        // Do not allow pausing after the deadline has already elapsed.
        const remaining = Math.max(0, state.deadline - Date.now());
        if (remaining <= 0) {
            submitExam(true);
            return;
        }
        // Save text and remaining time before disabling typing.
        state.typed = userInput.value;
        state.remainingMs = remaining;
        state.paused = true;
        userInput.disabled = true;
    }

    saveExamState(state);
    updatePauseButton();
    updateTimer();
}

function updateTimer() {
    const state = getExamState();
    const timer = document.getElementById("timer");
    if (!state || state.status !== "active") return;

    const remaining = state.paused
        ? Math.max(0, Number(state.remainingMs) || 0)
        : Math.max(0, state.deadline - Date.now());
    const totalSeconds = Math.ceil(remaining / 1000);
    const min = Math.floor(totalSeconds / 60);
    const sec = totalSeconds % 60;

    if (timer) {
        timer.innerText = `${state.paused ? "Paused — " : ""}Time: ${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
    }

    if (!state.paused && remaining <= 0) submitExam(true);
}

function submitExam(fromTimer = false) {
    const state = getExamState();
    if (!state || state.status !== "active") {
        if (!fromTimer) window.location.href = "index.html";
        return;
    }

    const btn = document.getElementById("submitBtn");
    if (btn) {
        btn.disabled = true;
        btn.innerText = "Processing...";
    }

    clearInterval(timerInterval);

    const userInput = document.getElementById("userInput");
    const typed = normalizeSpace(userInput?.value || "");
    state.typed = typed;
    state.status = "completed";
    state.completedAt = Date.now();
    const remainingAtSubmit = state.paused
        ? Math.max(0, Number(state.remainingMs) || 0)
        : Math.max(0, (state.deadline || Date.now()) - Date.now());
    state.timeTaken = Math.min(
        state.durationMinutes,
        Math.max(0.001, state.durationMinutes - remainingAtSubmit / 60000)
    );

    saveExamState(state);
    localStorage.setItem("typedText", typed);
    localStorage.setItem("timeTaken", String(state.timeTaken));

    setTimeout(() => {
        window.location.href = "result.html";
    }, 50);
}

// Highlight only an assessed full-stop difference.
function appendPunctuationMarkedToken(container, word, className) {
    for (const character of Array.from(String(word || ""))) {
        if (character === ".") {
            const mark = document.createElement("span");
            mark.className = className;
            mark.textContent = character;
            container.appendChild(mark);
        } else {
            container.appendChild(document.createTextNode(character));
        }
    }
    container.appendChild(document.createTextNode(" "));
}


// ---------- OPTIONAL AI FALSE-POSITIVE VERIFICATION ----------
// AI may clear a flagged substitution only for a verified spelling variant.
// It may clear an omission only when it identifies a nearby candidate token
// that JavaScript independently confirms is the same accepted word.
function getAiVerificationCandidates(result) {
    const candidates = [];
    (result.pairs || []).forEach((pair, pairIndex) => {
        if (pair.type !== "substitution" || pair.oi === null || pair.ti === null) return;
        const expected = result.originalWords[pair.oi];
        const candidate = result.typedWords[pair.ti];
        if (!/[\p{L}]/u.test(wordCore(expected)) || !/[\p{L}]/u.test(wordCore(candidate))) return;

        const classification = classifySubstitution(expected, candidate, result.originalWords, pair.oi);
        if (!classification.full && !classification.half) return;

        const context = (words, index) => words
            .slice(Math.max(0, index - 4), Math.min(words.length, index + 5))
            .join(" ").slice(0, 160);

        candidates.push({
            id: pairIndex,
            expected,
            candidate,
            referenceContext: context(result.originalWords, pair.oi),
            typedContext: context(result.typedWords, pair.ti)
        });
    });
    return candidates;
}

function getAiOmissionCandidates(result) {
    const candidates = [];
    const pairs = result.pairs || [];
    const typedPairByIndex = new Map();
    pairs.forEach(pair => {
        const indices = pair.tis || (pair.ti === null || pair.ti === undefined ? [] : [pair.ti]);
        indices.forEach(index => typedPairByIndex.set(index, pair));
    });

    pairs.forEach((pair, pairIndex) => {
        if (pair.type !== "omission" || pair.oi === null) return;
        const expected = result.originalWords[pair.oi];
        if (!/[\p{L}\p{N}]/u.test(wordCore(expected))) return;

        // Find the typed-text gap between the closest aligned words on either side.
        let previousTypedIndex = -1;
        let nextTypedIndex = result.typedWords.length;
        for (let k = pairIndex - 1; k >= 0; k--) {
            const prior = pairs[k];
            if (prior.type !== "addition" && prior.ti !== null && prior.ti !== undefined) {
                previousTypedIndex = Math.max(previousTypedIndex, ...(prior.tis || [prior.ti]));
                break;
            }
        }
        for (let k = pairIndex + 1; k < pairs.length; k++) {
            const next = pairs[k];
            if (next.type !== "addition" && next.ti !== null && next.ti !== undefined) {
                nextTypedIndex = Math.min(...(next.tis || [next.ti]));
                break;
            }
        }

        // Only consider unaligned typed words strictly between the aligned
        // neighbours. A word written before its required position is a reorder,
        // not proof that the reference word was correctly transcribed.
        const from = previousTypedIndex + 1;
        const to = nextTypedIndex;
        const typedOptions = [];
        for (let ti = from; ti < to; ti++) {
            const typedPair = typedPairByIndex.get(ti);
            // Only an unpaired addition can be reassigned safely. Never steal a
            // token already aligned to another reference word.
            if (typedPair?.type !== "addition") continue;
            typedOptions.push({ typedIndex: ti, token: result.typedWords[ti] });
        }
        // Keep the request bounded. If a very large unmatched gap exists,
        // skip it rather than asking AI to search an unmanageably broad span.
        if (!typedOptions.length || typedOptions.length > 8) return;

        candidates.push({
            id: pairIndex,
            expected,
            referenceContext: result.originalWords
                .slice(Math.max(0, pair.oi - 4), Math.min(result.originalWords.length, pair.oi + 5))
                .join(" ").slice(0, 160),
            typedContext: result.typedWords.slice(from, to).join(" ").slice(0, 160),
            typedOptions
        });
    });
    return candidates;
}

async function requestAiFalsePositiveVerification(candidates, omissionCandidates = []) {
    if (!candidates.length && !omissionCandidates.length) {
        return { status: "not-needed", approvedIds: [], approvedOmissionMatches: [] };
    }

    if (!AI_VERIFICATION_ENDPOINT ||
        !/^https:\/\/[^/]+/i.test(AI_VERIFICATION_ENDPOINT) ||
        AI_VERIFICATION_ENDPOINT.includes("PASTE_CLOUDFLARE")) {
        return { status: "not-configured", approvedIds: [], approvedOmissionMatches: [] };
    }
    // Avoid unexpectedly large requests or an excessive number of API calls.
    if (candidates.length > 100 || omissionCandidates.length > 100) {
        return { status: "too-many-candidates", approvedIds: [], approvedOmissionMatches: [] };
    }

    const batchSize = 10;
    const batchCount = Math.max(Math.ceil(candidates.length / batchSize), Math.ceil(omissionCandidates.length / batchSize));
    try {
        const batchResults = await Promise.all(Array.from({ length: batchCount }, async (_, batchIndex) => {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 18000);
            try {
                const response = await fetch(AI_VERIFICATION_ENDPOINT, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        items: candidates.slice(batchIndex * batchSize, (batchIndex + 1) * batchSize),
                        omissions: omissionCandidates.slice(batchIndex * batchSize, (batchIndex + 1) * batchSize)
                    }),
                    signal: controller.signal
                });
                if (!response.ok) throw new Error(`AI verification returned ${response.status}`);
                const data = await response.json();
                const allowedIds = new Set(candidates.slice(batchIndex * batchSize, (batchIndex + 1) * batchSize).map(item => item.id));
                const allowedOmissions = new Map(
                    omissionCandidates.slice(batchIndex * batchSize, (batchIndex + 1) * batchSize)
                        .map(item => [item.id, new Set(item.typedOptions.map(option => option.typedIndex))])
                );
                return {
                    approvedIds: Array.isArray(data.approvedIds)
                        ? data.approvedIds.filter(id => Number.isInteger(id) && allowedIds.has(id))
                        : [],
                    approvedOmissionMatches: Array.isArray(data.approvedOmissionMatches)
                        ? data.approvedOmissionMatches.filter(match =>
                            match && Number.isInteger(match.id) &&
                            Number.isInteger(match.typedIndex) &&
                            allowedOmissions.get(match.id)?.has(match.typedIndex))
                        : []
                };
            } finally {
                clearTimeout(timeout);
            }
        }));
        return {
            status: "completed",
            approvedIds: [...new Set(batchResults.flatMap(item => item.approvedIds))],
            approvedOmissionMatches: batchResults.flatMap(item => item.approvedOmissionMatches)
        };
    } catch (error) {
        console.warn("AI verification unavailable; using the original assessment.", error);
        return { status: "unavailable", approvedIds: [], approvedOmissionMatches: [] };
    }
}

function applyAiApprovedPairs(result, approvedIds, approvedOmissionMatches = []) {
    const approved = new Set(Array.isArray(approvedIds) ? approvedIds : []);
    approved.forEach(pairIndex => {
        const pair = result.pairs?.[pairIndex];
        if (!pair || pair.type !== "substitution" || pair.oi === null || pair.ti === null) return;

        const expected = result.originalWords[pair.oi];
        const candidate = result.typedWords[pair.ti];
        const classification = classifySubstitution(expected, candidate, result.originalWords, pair.oi);
        if (!classification.full && !classification.half) return;

        result.fullMistakes = Math.max(0, result.fullMistakes - classification.full);
        result.halfMistakes = Math.max(0, result.halfMistakes - classification.half);

        if (result.originalWordMark) result.originalWordMark[pair.oi] = false;
        if (result.typedWordMark) result.typedWordMark[pair.ti] = false;
        if (result.originalMark) result.originalMark[pair.oi] = false;
        if (result.typedMark) result.typedMark[pair.ti] = false;
        if (result.originalMarkType) result.originalMarkType[pair.oi] = null;
    });

    // A false omission is cleared only if Gemini points to a nearby addition
    // and the local evaluator independently confirms an exact/accepted variant.
    const consumedPairs = new Set();
    const replacements = [];
    for (const match of (Array.isArray(approvedOmissionMatches) ? approvedOmissionMatches : [])) {
        const omission = result.pairs?.[match.id];
        if (consumedPairs.has(match.id) || !omission || omission.type !== "omission" || omission.oi === null) continue;
        const typedIndex = match.typedIndex;
        if (!Number.isInteger(typedIndex) || typedIndex < 0 || typedIndex >= result.typedWords.length) continue;

        const additionIndex = result.pairs.findIndex((pair, index) =>
            !consumedPairs.has(index) && pair.type === "addition" && pair.ti === typedIndex);
        if (additionIndex < 0) continue;

        const expected = result.originalWords[omission.oi];
        const candidate = result.typedWords[typedIndex];
        if (!wordLetters(expected) || wordLetters(expected) !== wordLetters(candidate)) continue;

        consumedPairs.add(match.id);
        consumedPairs.add(additionIndex);
        replacements.push({ oi: omission.oi, ti: typedIndex, type: "match" });
        result.fullMistakes = Math.max(0, result.fullMistakes - 2);
        if (result.originalWordMark) result.originalWordMark[omission.oi] = false;
        if (result.typedWordMark) result.typedWordMark[typedIndex] = false;
        if (result.originalMark) result.originalMark[omission.oi] = false;
        if (result.typedMark) result.typedMark[typedIndex] = false;
        if (result.originalMarkType) result.originalMarkType[omission.oi] = null;
    }
    if (consumedPairs.size) {
        result.pairs = result.pairs.filter((_, index) => !consumedPairs.has(index))
            .concat(replacements)
            .sort((a, b) => a.oi - b.oi || a.ti - b.ti);
    }

    result.mistakes = result.fullMistakes + result.halfMistakes / 2;
    const denominator = Number(result.masterWordCount || 0);
    result.errorPercentage = denominator
        ? Number(((result.mistakes * 100) / denominator).toFixed(2))
        : 0;
    return result;
}

// ---------- RESULT PAGE ----------
async function showResult() {
    const state = getExamState();
    if (!state || state.status !== "completed") {
        const lastResult = readJSON("lastResult", null);
        if (!lastResult) {
            window.location.href = "index.html";
            return;
        }
    }

    const current = state?.status === "completed"
        ? state
        : readJSON("lastResult", null);

    if (!current) {
        window.location.href = "index.html";
        return;
    }

    const passage = current.passage || localStorage.getItem("currentPassage") || "";
    const typed = current.typed ?? localStorage.getItem("typedText") ?? "";
    const timeTaken = Number(current.timeTaken || localStorage.getItem("timeTaken") || 0.001);

    const result = evaluateSSC(passage, typed);
    const previousResult = readJSON("lastResult", null);
    const cachedVerification = previousResult &&
        previousResult.attemptId === (current.attemptId || current.id) &&
        Array.isArray(previousResult.aiApprovedPairs) &&
        Array.isArray(previousResult.aiApprovedOmissions) &&
        ["completed", "unavailable", "not-configured", "not-needed", "too-many-candidates"].includes(previousResult.aiVerificationStatus);

    let aiVerification;
    if (cachedVerification) {
        aiVerification = {
            status: previousResult.aiVerificationStatus,
            approvedIds: previousResult.aiApprovedPairs,
            approvedOmissionMatches: previousResult.aiApprovedOmissions
        };
    } else {
        const resultBoxForStatus = document.getElementById("resultBox");
        if (resultBoxForStatus) {
            resultBoxForStatus.replaceChildren();
            const status = document.createElement("p");
            status.id = "aiVerificationStatus";
            status.textContent = "AI is checking flagged words and possible false omissions...";
            resultBoxForStatus.appendChild(status);
        }
        const candidates = getAiVerificationCandidates(result);
        const omissionCandidates = getAiOmissionCandidates(result);
        aiVerification = await requestAiFalsePositiveVerification(candidates, omissionCandidates);
    }

    applyAiApprovedPairs(result, aiVerification.approvedIds, aiVerification.approvedOmissionMatches);
    const wordsTypedCount = result.typedWords.length;
    const grossWPM = Number((wordsTypedCount / timeTaken).toFixed(2));
    const netWPM = Number(Math.max(0, grossWPM - (result.mistakes / timeTaken)).toFixed(2));

    const resultRecord = {
        id: current.resultId || makeId("result"),
        attemptId: current.id,
        passage,
        typed,
        grossWPM,
        netWPM,
        accuracy: Number(Math.max(0, 100 - result.errorPercentage).toFixed(2)),
        errorPercentage: result.errorPercentage,
        fullMistakes: result.fullMistakes,
        halfMistakes: result.halfMistakes,
        mistakes: result.mistakes,
        aiVerificationStatus: aiVerification.status,
        aiApprovedPairs: aiVerification.approvedIds,
        aiApprovedOmissions: aiVerification.approvedOmissionMatches,
        timeTaken,
        passageName: current.passageName || localStorage.getItem("currentPassageName") || "",
        date: current.completedAt
            ? new Date(current.completedAt).toLocaleString()
            : new Date().toLocaleString()
    };

    current.resultId = resultRecord.id;
    saveExamState(current);

    if (localStorage.getItem("lastSavedResultId") !== resultRecord.id) {
        saveHistoryRecord(resultRecord);
        localStorage.setItem("lastSavedResultId", resultRecord.id);
    }
    writeJSON("lastResult", resultRecord);

    const resultBox = document.getElementById("resultBox");
    if (resultBox) {
        resultBox.replaceChildren();
        const aiStatus = document.createElement("p");
        aiStatus.className = "ai-verification-status";
        if (aiVerification.status === "completed") {
            const clearedCount = aiVerification.approvedIds.length + aiVerification.approvedOmissionMatches.length;
            aiStatus.textContent = clearedCount
                ? `AI verification complete: ${aiVerification.approvedIds.length} false-positive word error(s) and ${aiVerification.approvedOmissionMatches.length} false omission(s) cleared.`
                : "AI verification complete: no false-positive word errors or omissions were confirmed.";
        } else if (aiVerification.status === "not-needed") {
            aiStatus.textContent = "AI verification: no flagged words or possible false omissions needed checking.";
        } else if (aiVerification.status === "not-configured") {
            aiStatus.textContent = "AI verification is not configured yet; the standard assessment is shown.";
        } else if (aiVerification.status === "too-many-candidates") {
            aiStatus.textContent = "AI verification was skipped because too many words were flagged; the standard assessment is shown.";
        } else {
            aiStatus.textContent = "AI verification was unavailable; the standard assessment is shown.";
        }
        resultBox.appendChild(aiStatus);

        const lines = [
            ["Gross WPM", resultRecord.grossWPM],
            ["Net WPM", resultRecord.netWPM],
            ["Accuracy", `${resultRecord.accuracy}%`],
            ["SSC Error %", `${resultRecord.errorPercentage}%`],
            ["Full Mistakes", resultRecord.fullMistakes],
            ["Half Mistakes", resultRecord.halfMistakes],
            ["Total Mistakes", resultRecord.mistakes],
            ["Time Used", `${timeTaken.toFixed(2)} min`]
        ];
        lines.forEach(([label, value]) => {
            const p = document.createElement("p");
            const b = document.createElement("b");
            b.textContent = `${label}:`;
            p.appendChild(b);
            p.append(` ${value}`);
            resultBox.appendChild(p);
        });
    }

    const originalBox = document.getElementById("originalBox");
    const typedBox = document.getElementById("typedBox");
    if (!originalBox || !typedBox) return;

    originalBox.replaceChildren();
    typedBox.replaceChildren();

    const origFrag = document.createDocumentFragment();
    result.originalWords.forEach((word, i) => {
        const span = document.createElement("span");
        if (result.originalMarkType?.[i] === "omission" && /[\p{L}\p{N}]/u.test(wordCore(word))) {
            span.classList.add("omitted-word");
            span.textContent = word + " ";
        } else if (result.originalWordMark?.[i]) {
            span.classList.add("wrong-word");
            span.textContent = word + " ";
        } else if (result.originalPunctuationMark?.[i]) {
            appendPunctuationMarkedToken(span, word, "wrong-word");
        } else {
            span.textContent = word + " ";
        }
        origFrag.appendChild(span);
    });
    originalBox.appendChild(origFrag);

    const typedFrag = document.createDocumentFragment();
    result.typedWords.forEach((word, i) => {
        const span = document.createElement("span");
        if (result.typedWordMark?.[i]) {
            span.classList.add("typed-mistake");
            span.textContent = word + " ";
        } else if (result.typedPunctuationMark?.[i]) {
            appendPunctuationMarkedToken(span, word, "typed-mistake");
        } else {
            span.textContent = word + " ";
        }
        typedFrag.appendChild(span);
    });
    typedBox.appendChild(typedFrag);
}

// ---------- RESULT DOWNLOAD ----------
function escapeReportHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function buildComparisonReport(words, marks, markTypes, typedClass) {
    return words.map((word, i) => {
        let className = "";
        if (typedClass) {
            if (marks?.[i]) className = "typed-mistake";
        } else if (markTypes?.[i] === "omission") {
            className = "omitted-word";
        } else if (marks?.[i]) {
            className = "wrong-word";
        }

        const safeWord = escapeReportHtml(word) + " ";
        return className
            ? `<span class="${className}">${safeWord}</span>`
            : safeWord;
    }).join("");
}

function pdfEscape(value) {
    return String(value ?? "")
        .replace(/\\/g, "\\\\")
        .replace(/\(/g, "\\(")
        .replace(/\)/g, "\\)")
        .replace(/\r?\n/g, " ");
}

function pdfSafeText(value) {
    return String(value ?? "")
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/\u2013/g, "-")
        .replace(/\u2014/g, "-")
        .replace(/\u2026/g, "...")
        .replace(/[^\x20-\x7E]/g, "?");
}

function pdfTextWidth(text, fontSize) {
    return pdfSafeText(text).length * fontSize * 0.52;
}

function pdfWrapText(text, maxWidth, fontSize) {
    const words = pdfSafeText(text).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [""];
    const lines = [];
    let line = "";
    words.forEach(word => {
        const candidate = line ? `${line} ${word}` : word;
        if (pdfTextWidth(candidate, fontSize) <= maxWidth || !line) {
            line = candidate;
        } else {
            lines.push(line);
            line = word;
        }
    });
    if (line) lines.push(line);
    return lines;
}

function pdfAddText(commands, text, x, y, fontSize, options = {}) {
    const color = options.color || [0, 0, 0];
    commands.push(`${color[0]} ${color[1]} ${color[2]} rg`);
    commands.push(`BT /F1 ${fontSize} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfEscape(pdfSafeText(text))}) Tj ET`);
}

function pdfAddWord(commands, word, x, y, fontSize, type) {
    const safe = pdfSafeText(word);
    const width = pdfTextWidth(safe, fontSize);

    if (type === "omission") {
        commands.push(`0.827 0.118 0.118 rg`);
        commands.push(`${x.toFixed(2)} ${(y - 2).toFixed(2)} ${Math.max(width, 2).toFixed(2)} ${(fontSize + 3).toFixed(2)} re f`);
        pdfAddText(commands, safe, x, y, fontSize, { color: [1, 1, 1] });
    } else if (type === "wrong") {
        commands.push(`1 0.945 0.463 rg`);
        commands.push(`${x.toFixed(2)} ${(y - 2).toFixed(2)} ${Math.max(width, 2).toFixed(2)} ${(fontSize + 3).toFixed(2)} re f`);
        pdfAddText(commands, safe, x, y, fontSize);
    } else if (type === "typed") {
        pdfAddText(commands, safe, x, y, fontSize);
        commands.push(`0.082 0.396 0.753 RG`);
        commands.push(`1.5 w ${x.toFixed(2)} ${(y - 2).toFixed(2)} m ${(x + width).toFixed(2)} ${(y - 2).toFixed(2)} l S`);
    } else {
        pdfAddText(commands, safe, x, y, fontSize);
    }

    return width;
}

function pdfAddComparison(commands, words, originalMark, originalMarkType, typedMark, x, y, width, fontSize, pageState, type) {
    const spaceWidth = pdfTextWidth(" ", fontSize);
    let cx = x;
    let cy = y;
    const lineHeight = fontSize + 5;

    words.forEach((word, i) => {
        const safe = pdfSafeText(word);
        const wordWidth = pdfTextWidth(safe, fontSize);
        const needed = wordWidth + spaceWidth;

        if (cx !== x && cx + needed > x + width) {
            cx = x;
            cy -= lineHeight;
        }

        if (cy < pageState.bottom) {
            pageState.newPage();
            cy = pageState.y;
            cx = x;
        }

        let marker = null;
        if (type === "original") {
            if (originalMarkType?.[i] === "omission") marker = "omission";
            else if (originalMark?.[i]) marker = "wrong";
        } else if (typedMark?.[i]) {
            marker = "typed";
        }

        pdfAddWord(commands, safe, cx, cy, fontSize, marker);
        cx += needed;
    });

    return cy - lineHeight;
}

function createPdfDocument(record, result, allottedMinutes) {
    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const margin = 42;
    const contentWidth = pageWidth - margin * 2;
    const fontSize = 10;
    const lineHeight = 15;
    const columnGap = 10;
    const columnWidth = (contentWidth - columnGap) / 2;
    const columnPadding = 10;
    const textWidth = columnWidth - columnPadding * 2;
    const commandsByPage = [];
    let commands = [];
    let y = pageHeight - margin;

    const pushPage = () => {
        if (commands.length) commandsByPage.push(commands);
        commands = [];
        y = pageHeight - margin;
    };

    const ensure = needed => {
        if (y - needed < margin + 30) pushPage();
    };

    const heading = (text, size = 16, gapAfter = 10) => {
        ensure(size + gapAfter);
        pdfAddText(commands, text, margin, y, size, { color: [0.08, 0.08, 0.08] });
        y -= size + gapAfter;
    };

    const line = (text, size = 10, gap = 15) => {
        ensure(gap);
        pdfAddText(commands, text, margin, y, size);
        y -= gap;
    };

    // ---------- REPORT HEADER ----------
    heading("TranscribeHere - Result", 18, 12);
    line(`Date: ${record.date}`);
    line(`Passage: ${record.passageName || "Custom Passage"}`);
    line(`Time Taken: ${Number(record.timeTaken || 0).toFixed(2)} min`);
    line(`Time Limit: ${allottedMinutes ? allottedMinutes.toFixed(2) + " min" : "Not available"}`);
    line(`Words in Real Passage: ${result.masterWordCount ?? result.originalWords.length}`);
    line(`Words Typed: ${result.typedWords.length}`);

    y -= 4;
    heading("Statistics", 13, 8);
    line(`Gross WPM: ${record.grossWPM}`);
    line(`Net WPM: ${record.netWPM}`);
    line(`Accuracy: ${record.accuracy}%`);
    line(`SSC Error %: ${record.errorPercentage}%`);
    line(`Full Mistakes: ${record.fullMistakes}`);
    line(`Half Mistakes: ${record.halfMistakes}`);
    line(`Total Mistakes: ${record.mistakes}`);

    y -= 4;
    heading("Comparison", 13, 7);
    pdfAddText(commands, "Red text / red box = Omitted word", margin, y, 9.5, { color: [0.827, 0.118, 0.118] });
    y -= 13;
    pdfAddText(commands, "Yellow highlight = Wrong word", margin, y, 9.5, { color: [0.35, 0.35, 0.35] });
    y -= 13;
    pdfAddText(commands, "Blue underline = Typed mistake", margin, y, 9.5, { color: [0.082, 0.396, 0.753] });
    y -= 16;

    // ---------- COMPARISON FLOW ----------
    // Build independent wrapped lines for both sides. The comparison area uses
    // the remaining page height instead of a fixed-height box, so long passages
    // naturally continue onto additional pages.
    const wrapWords = words => {
        const lines = [];
        let lineWords = [];
        let lineWidth = 0;
        const spaceWidth = pdfTextWidth(" ", fontSize);

        words.forEach((word, index) => {
            const safe = pdfSafeText(word);
            const wordWidth = pdfTextWidth(safe, fontSize);
            const needed = wordWidth + (lineWords.length ? spaceWidth : 0);

            if (lineWords.length && lineWidth + needed > textWidth) {
                lines.push(lineWords);
                lineWords = [];
                lineWidth = 0;
            }

            lineWords.push(index);
            lineWidth += wordWidth + (lineWords.length > 1 ? spaceWidth : 0);
        });

        if (lineWords.length) lines.push(lineWords);
        return lines;
    };

    const originalLines = wrapWords(result.originalWords);
    const typedLines = wrapWords(result.typedWords);
    const totalLines = Math.max(originalLines.length, typedLines.length, 1);

    const drawColumnBorder = (topY, bottomY) => {
        const height = topY - bottomY;
        commands.push(`0.78 0.78 0.78 RG 0.8 w ${margin.toFixed(2)} ${bottomY.toFixed(2)} ${columnWidth.toFixed(2)} ${height.toFixed(2)} re S`);
        commands.push(`0.78 0.78 0.78 RG 0.8 w ${(margin + columnWidth + columnGap).toFixed(2)} ${bottomY.toFixed(2)} ${columnWidth.toFixed(2)} ${height.toFixed(2)} re S`);
    };

    let lineIndex = 0;
    let firstComparisonPage = true;

    while (lineIndex < totalLines) {
        const topY = y;
        const headerSpace = firstComparisonPage ? 24 : 8;
        const bottomY = margin + 30;
        const availableHeight = topY - bottomY;
        const linesPerPage = Math.max(1, Math.floor((availableHeight - headerSpace) / lineHeight));
        const endLine = Math.min(totalLines, lineIndex + linesPerPage);

        // The boxes expand to the actual available page area. Only the first
        // comparison page contains the column labels.
        drawColumnBorder(topY, bottomY);

        if (firstComparisonPage) {
            pdfAddText(commands, "Original Passage", margin + columnPadding, topY - 17, 11);
            pdfAddText(commands, "Your Transcription", margin + columnWidth + columnGap + columnPadding, topY - 17, 11);
        }

        const textStartY = topY - headerSpace - 2;
        for (let li = lineIndex; li < endLine; li++) {
            const rowY = textStartY - (li - lineIndex) * lineHeight;
            let leftX = margin + columnPadding;
            let rightX = margin + columnWidth + columnGap + columnPadding;

            (originalLines[li] || []).forEach(i => {
                const word = result.originalWords[i];
                let marker = null;
                if (result.originalMarkType?.[i] === "omission" && /[\p{L}\p{N}]/u.test(wordCore(word))) marker = "omission";
                else if (result.originalWordMark?.[i] || result.originalPunctuationMark?.[i]) marker = "wrong";
                const width = pdfAddWord(commands, word, leftX, rowY, fontSize, marker);
                leftX += width + pdfTextWidth(" ", fontSize);
            });

            (typedLines[li] || []).forEach(i => {
                const word = result.typedWords[i];
                const width = pdfAddWord(commands, word, rightX, rowY, fontSize,
                    (result.typedWordMark?.[i] || result.typedPunctuationMark?.[i]) ? "typed" : null);
                rightX += width + pdfTextWidth(" ", fontSize);
            });
        }

        lineIndex = endLine;
        commandsByPage.push(commands);
        commands = [];
        y = pageHeight - margin;
        firstComparisonPage = false;
    }

    // Add page numbers to every page.
    const totalPages = commandsByPage.length;
    commandsByPage.forEach((pageCommands, index) => {
        pageCommands.push(`0.4 0.4 0.4 rg`);
        pageCommands.push(`BT /F1 8 Tf ${margin} 22 Td (Generated by TranscribeHere) Tj ET`);
        pageCommands.push(`BT /F1 8 Tf ${(pageWidth - 90).toFixed(2)} 22 Td (Page ${index + 1} of ${totalPages}) Tj ET`);
    });

    const objects = [];
    const addObj = body => { objects.push(body); return objects.length; };
    const catalog = addObj("<< /Type /Catalog /Pages 2 0 R >>");
    addObj("");
    const fontObj = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
    const pageRefs = [];

    commandsByPage.forEach(pageCommands => {
        const stream = pageCommands.join("\n");
        const streamObj = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        const pageObj = addObj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontObj} 0 R >> >> /Contents ${streamObj} 0 R >>`);
        pageRefs.push(pageObj);
    });

    objects[1] = `<< /Type /Pages /Kids [${pageRefs.map(n => `${n} 0 R`).join(" ")}] /Count ${pageRefs.length} >>`;

    let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
    const offsets = [0];
    objects.forEach((obj, i) => {
        offsets[i + 1] = pdf.length;
        pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;

    return pdf;
}

function downloadResult() {
    const record = readJSON("lastResult", null);
    if (!record) {
        alert("No result is available to download.");
        return;
    }

    const passage = record.passage || "";
    const typed = record.typed || "";
    const result = evaluateSSC(passage, typed);
    applyAiApprovedPairs(result, record.aiApprovedPairs || [], record.aiApprovedOmissions || []);
    const allottedMinutes = Number(
        getExamState()?.durationMinutes || localStorage.getItem("currentTime") || 0
    );

    const pdf = createPdfDocument(record, result, allottedMinutes);
    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xFF;
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const datePart = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `TranscribeHere-Result-${datePart}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- HISTORY ----------
function saveHistoryRecord(record) {
    const history = readJSON("history", []);
    if (history.some(h => h.id === record.id || h.attemptId === record.attemptId)) return;

    history.push(record);
    // Keep storage bounded.
    if (history.length > 100) history.splice(0, history.length - 100);
    writeJSON("history", history);
}

// ---------- NAVIGATION ----------
function retryTest() {
    const last = readJSON("lastResult", null);
    const source = last || getExamState();
    if (!source?.passage) {
        window.location.href = "index.html";
        return;
    }

    const now = Date.now();
    const state = {
        id: makeId("attempt"),
        passage: source.passage,
        durationMinutes: Number(source.durationMinutes || localStorage.getItem("currentTime") || 5),
        startedAt: now,
        deadline: now + Number(source.durationMinutes || localStorage.getItem("currentTime") || 5) * 60000,
        typed: "",
        status: "active",
        passageName: source.passageName || ""
    };
    saveExamState(state);
    localStorage.setItem("currentPassage", state.passage);
    localStorage.setItem("currentTime", String(state.durationMinutes));
    localStorage.removeItem("lastResult");
    window.location.href = "exam.html";
}

function goHome() {
    window.location.href = "index.html";
}

function toggleDarkMode() {
    document.body.classList.toggle("dark");
    localStorage.setItem(
        "darkMode",
        document.body.classList.contains("dark") ? "on" : "off"
    );
}

function openKCPage() {
    window.location.href = "kc-matters.html";
}

function openRamdhariPage() {
    window.location.href = "ramdhari-khand-1.html";
}

function selectMatter(text, name) {
    localStorage.setItem("selectedMatter", text);
    localStorage.setItem("currentPassageName", name);
    window.location.href = "index.html";
}

applyGuiSize();
applyFontSize();
