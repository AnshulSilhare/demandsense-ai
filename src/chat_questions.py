"""
DemandSense AI: understands a chat question without AI
======================================================
Used when Gemini is not available. It finds the products, the region, the numbers and the
kind of question. It never guesses a number: if one is missing, `Question.missing` says which.

Author: Anshul Silhare
"""

import re
from dataclasses import dataclass, field
from difflib import get_close_matches
from typing import List, Optional

from config import PRODUCTS

NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "twelve": 12, "fourteen": 14, "fifteen": 15, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "hundred": 100,
}
# Words in product names that say nothing about which product is meant
VAGUE = {"premium", "pure", "fresh", "instant", "traditional", "pack", "green", "face", "liquid", "bag", "bar", "hair", "wash", "floor"}
# Everyday goods that people may ask about but the sample data does not have
NOT_SOLD = {"soap", "shampoo", "toothpaste", "milk", "bread", "sugar", "coffee", "atta", "flour", "wheat", "dal", "ghee",
            "cola", "water", "egg", "curd", "paneer", "cheese", "yogurt", "jam", "pasta", "cereal", "deodorant", "perfume"}
CATEGORIES = {
    "home care": "Home Care", "packaged food": "Packaged Food", "dairy": "Dairy", "staple": "Staples",
    "health food": "Health Foods", "snack": "Snacks", "beverage": "Beverages", "drink": "Beverages",
    "personal care": "Personal Care", "condiment": "Condiments", "confectionery": "Confectionery",
}
REGION_WORDS = {
    "NORTH": r"north(?:ern)?|delhi|ncr", "SOUTH": r"south(?:ern)?|chennai", "WEST": r"west(?:ern)?|mumbai",
    "EAST": r"east(?:ern)?|kolkata", "CENTRAL": r"central|nagpur",
}
FESTIVAL_WORDS = {
    "diwali": r"diwali|deepavali", "holi": r"holi", "navratri": r"navratri|navaratri", "eid": r"eid",
    "ganesh_chaturthi": r"ganesh(?: chaturthi)?|ganpati", "pongal": r"pongal|sankranti",
}
SEASON_WORDS = {
    "monsoon": r"monsoon|rain\w*", "winter": r"winters?|cold weather", "summer": r"summers?|hot weather", "wedding": r"weddings?|marriage",
}
TERMS = {
    "safety_stock": r"safety stock|buffer stock", "reorder_point": r"reorder point|\brop\b",
    "days_of_stock": r"days of (?:stock|supply|cover)|\bdos\b", "service_level": r"service level",
    "accuracy": r"\bmape\b|average error|forecast error", "lead_time": r"lead time|delivery time",
    "at_risk": r"(?:revenue|sales|sales value|value) at risk", "sensitivity": r"price sensitivity|elasticity",
    "abc": r"\babc\b", "holding_cost": r"holding cost|carrying cost", "stockout": r"stock ?outs?",
    "what_if": r"what-if screen|what if screen",
}
# The five forecast methods. Their names are taken out of the question first, so "Holt-Winters" is not read as winter
METHODS = {
    "xgboost": r"\bxg ?boost\b", "holt_winters": r"\bholt(?:[- ]?winters?)?\b|\bexponential smoothing\b", "arima": r"\bs?arimax?\b",
    "regression": r"\b(?:(?:seasonal|festival|ridge) )?(?:(?:\+|and|&) festival )?regression\b", "moving_average": r"\bmoving average\b|\bwma\b",
}

UP = r"\b(?:up|rises?|rising|raised?|raising|increas\w*|higher|hikes?|more|grows?|growing|growth|jumps?|surges?|spikes?|extra|gains?|costlier|expensive|climbs?)\b"
DOWN = r"\b(?:down|drops?|dropped|dropping|falls?|falling|fell|cuts?|cutting|reduc\w*|lower\w*|decreas\w*|declin\w*|less|fewer|discount\w*|cheaper|off|slash\w*|shrinks?|dips?|slows?|lose|loses|losing|lost)\b"
HYPOTHETICAL = r"\b(?:what if|what happens|if|suppose|imagine|assum\w+|scenario|simulat\w+|effect of|impact of|how would|what would)\b"


@dataclass
class Question:
    text: str
    products: List[str] = field(default_factory=list)     # codes named in the question
    unsure: List[str] = field(default_factory=list)       # products that fit equally well
    unknown_product: Optional[str] = None
    region: Optional[str] = None
    regions: List[str] = field(default_factory=list)
    festival: Optional[str] = None
    category: Optional[str] = None
    term: Optional[str] = None
    method: Optional[str] = None                          # the first forecast method named in the question
    changes: dict = field(default_factory=dict)           # price, demand, promo, delay, lead_time, price_to, price_by
    missing: List[str] = field(default_factory=list)      # a change was named without a number
    stock: Optional[int] = None
    service: Optional[str] = None
    days: Optional[int] = None
    month: Optional[str] = None
    limit: Optional[int] = None
    kind: Optional[str] = None


def _stem(word: str) -> str:
    return word[:-1] if len(word) > 3 and word.endswith("s") and not word.endswith("ss") else word


def _name_words(name: str) -> List[str]:
    return [_stem(w) for w in re.findall(r"[a-z]+", name.lower()) if len(w) > 2 and w != "pack"]


_NAMES = {p["sku_id"]: _name_words(p["name"]) for p in PRODUCTS}
_ALL_WORDS = sorted({w for words in _NAMES.values() for w in words if len(w) >= 5 and w not in VAGUE})
_WORD_SENSE = {"chai": "tea", "biscuit": "biscuit", "cookie": "biscuit", "maggi": "noodle", "crisp": "chip", "aata": "atta", "chaval": "rice"}


def find_products(text: str):
    """Returns (codes in the order they are named, codes that fit equally well)."""
    codes = []
    for m in re.finditer(r"\bsku[\s\-#]*(\d{1,3})\b", text):
        code = f"SKU{int(m.group(1)):03d}"
        if code not in codes:
            codes.append(code)
    if codes:
        return codes, []

    words = [_stem(w) for w in re.findall(r"[a-z]+", text)]
    words = [_WORD_SENSE.get(w, w) for w in words]
    for i, w in enumerate(words):    # small typing mistakes in long words
        if len(w) >= 5 and w not in _ALL_WORDS and w not in VAGUE:
            near = get_close_matches(w, _ALL_WORDS, n=1, cutoff=0.84)
            words[i] = near[0] if near else w

    hits = {}
    for sku, name in _NAMES.items():
        at = {i for i, w in enumerate(words) if w in name}
        strong = {words[i] for i in at if words[i] not in VAGUE}
        if strong or len({words[i] for i in at}) >= 2:
            hits[sku] = at
    # "sunflower oil" also touches "coconut hair oil": keep the product that explains more words
    best = {s: at for s, at in hits.items() if not any(at < other for other in hits.values())}
    same = [s for s, at in best.items() if sum(at == other for other in best.values()) > 1]
    if same:
        clear = [s for s in best if s not in same]
        return (sorted(clear, key=lambda s: min(best[s])), []) if clear else ([], same)
    return sorted(best, key=lambda s: min(best[s])), []


def _plain_numbers(text: str) -> str:
    """Write numbers one way: "1,00,000", "5k", "2 lakh", "ten" and "a week" become digits."""
    text = re.sub(r"(?<=\d),(?=\d)", "", text)
    text = re.sub(r"\b(\d+(?:\.\d+)?)\s*k\b", lambda m: str(int(float(m.group(1)) * 1000)), text)
    text = re.sub(r"\b(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?)\b", lambda m: str(int(float(m.group(1)) * 100000)), text)
    text = re.sub(r"\ba couple of (?=days|weeks)", "2 ", text)
    text = re.sub(r"\b(?:a|an|one) (?=(?:week|day|month)\b)", "1 ", text)
    return re.sub(r"\b(" + "|".join(NUMBER_WORDS) + r")\b", lambda m: str(NUMBER_WORDS[m.group(1)]), text)


def _has(pattern: str, text: str) -> bool:
    return bool(re.search(pattern, text))


def _signed(value: float, clause: str) -> Optional[float]:
    """Plus or minus, from the nearest up or down word. None if the clause has neither."""
    number = re.search(r"\d", clause)
    at = number.start() if number else 0
    near = [(abs(m.start() - at), sign) for pattern, sign in ((DOWN, -1), (UP, 1)) for m in re.finditer(pattern, clause)]
    if re.search(r"-\s*\d", clause) and not re.search(r"\w-\d", clause):
        return -value
    return value * min(near)[1] if near else None


def _read_changes(q: Question, text: str):
    asks_if = _has(HYPOTHETICAL, text)
    if _has(r"\bbuy \d+,? get \d+\b", text):
        q.missing.append("promo")        # nobody can know how much extra it sells
        return
    for clause in re.split(r",|;|\?|\.(?!\d)|\band\b|\bplus\b|\bwith\b|\bwhile\b|\bbut\b|\balso\b", text):
        service = re.search(r"(90|95|99)\s*(?:%|percent)?\s*service|service level\D{0,6}(90|95|99)", clause)
        if service:
            q.service = {"99": "A", "95": "B", "90": "C"}[service.group(1) or service.group(2)]
            continue
        held = re.search(r"(?:stock (?:is|of|to|was|were)|have|has|hold|only)\s+(?:only\s+|just\s+)?(\d{2,})(?!\s*(?:%|percent|days?|weeks?))|(\d+)\s*(?:units?|pieces?|packs?)?\s*(?:are |is )?(?:left|in stock|on hand|of stock)", clause)
        if held:
            q.stock = int(held.group(1) or held.group(2))
            continue

        percent = re.search(r"(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)", clause)
        span = re.search(r"(\d+)[\s\-]*(day|week)", clause)
        days = int(span.group(1)) * (7 if span.group(2) == "week" else 1) if span else None
        value = float(percent.group(1)) if percent else None

        if _has(r"\b(?:deliver\w*|supplier|shipment|lead time|late|later|delay\w*|arriv\w*|transport)\b", clause) and not percent:
            late = _has(r"\b(?:late|later|delay\w*|longer|extra|more|slower|slips?)\b", clause)
            fast = _has(r"\b(?:faster|earlier|sooner|quicker|early|shorter|less)\b", clause)
            if days is not None and (late or fast):
                q.changes["delay"] = days if late else -days
            elif days is not None and _has(r"\b(?:takes?|taking|lead time|becomes?|in|within|delivery)\b", clause):
                q.changes["lead_time"] = days
            elif days is None and late and asks_if:
                q.missing.append("delay")
        elif _has(r"\b(?:price[sd]?|pricing|discount\w*|cheaper|costlier|expensive|mrp)\b|(?:%|percent) off\b|₹|\brs\b|\brupees?\b", clause) \
                and (asks_if or percent) and not _has(r"\bpromo\w*\b(?!.*\bdiscount)", clause):
            money = re.search(r"\b(to|at|of|is|becomes|by)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)(?!\s*(?:%|percent|\d))", clause)
            signed = _signed(value, clause) if percent else None
            if signed is not None:
                q.changes["price"] = signed
            elif money and not percent:
                amount = float(money.group(2))
                if money.group(1) == "by":
                    amount = _signed(amount, clause)
                    if amount is not None:
                        q.changes["price_by"] = amount
                else:
                    q.changes["price_to"] = amount
            if not {"price", "price_by", "price_to"} & set(q.changes) and asks_if:
                q.missing.append("price")
        elif _has(r"\b(?:promo\w*|offers?|campaign|scheme|advert\w*|bogo)\b", clause):
            if percent:
                q.changes["promo"] = value
            elif asks_if:
                q.missing.append("promo")
        elif _has(r"\b(?:demand|sales|sells?|selling|customers?|consumption|buyers?|rush)\b", clause):
            times = re.search(r"(\d+(?:\.\d+)?)\s*(?:x|times)\b", clause)
            if percent and _signed(value, clause) is not None:
                q.changes["demand"] = _signed(value, clause)
            elif _has(r"\bdoubl\w+\b", clause):
                q.changes["demand"] = 100.0
            elif _has(r"\btripl\w+\b", clause):
                q.changes["demand"] = 200.0
            elif _has(r"\b(?:halves|halved|half)\b", clause):
                q.changes["demand"] = -50.0
            elif times and asks_if:
                q.changes["demand"] = round((float(times.group(1)) - 1) * 100, 1)
            elif asks_if and (_has(UP, clause) or _has(DOWN, clause)):
                q.missing.append("demand")


def _find_kind(q: Question, t: str) -> str:
    one = bool(q.products)
    many = _has(r"\b(?:which|what|all|every|each|most|top|best|worst|least|any|other|how many|list)\b.{0,40}\b(?:products?|skus?|items?|ones)\b", t)
    whole = many or bool(q.category) or _has(r"\bportfolio\b|\bmost (?:at risk|urgent)\b|\b(?:what|who|which)(?:'s| is| are) (?:most )?(?:at risk|urgent)\b|\b(?:order|runs? out|buy) first\b|\bbest[- ]?sell\w*|\b(?:daily|morning|executive) (?:brief|summary)\b|\bbrief\b|\beverything\b|\boverview\b|\bwhich ones?\b|\b(?:total|all|money for|need for)\b.{0,12}\borders?\b|\bwhat (?:should|do|must) (?:i|we) (?:need to )?(?:order|buy|restock)\b", t)

    if _has(r"\b(?:weather|cricket|football|joke|poem|song|movie|news|president|prime minister|capital of|recipe|bitcoin|crypto|share price|stock market|homework|translate)\b", t):
        return "off_topic"
    if q.unknown_product:
        return "unknown_product"
    if _has(r"\b(?:real|actual|genuine|fake|sample|synthetic) (?:data|company|sales|numbers|stock)\b|\bwhere (?:does|do|is|are) (?:the|this|your|these) (?:data|numbers)|\b(?:is|are) (?:this|these|the data|the numbers|it) (?:real|fake|true)\b|\bwhich company\b|\bdata source\b", t):
        return "data"
    if _has(r"\bwho (?:made|built|created|wrote|developed)\b|\bwhose (?:app|project)\b", t):
        return "author"
    if _has(r"\b(?:you|u) (?:please )?(?:place|send|make|submit|create|raise) (?:the |an |this |my |a )?(?:purchase )?(?:order|po)\b|^(?:please )?(?:place|send|submit) (?:the |an |this |my |a )?(?:purchase )?(?:order|po)\b", t):
        return "cannot_order"
    if _has(r"\b(?:profits?|profitable|margins?|unit costs?|cost price)\b", t):
        return "no_costs"
    if _has(r"\b(?:today'?s date|what date|which date is it|what day is it)\b", t):
        return "date"
    if q.changes:
        return "what_if"
    if q.missing or (_has(r"\bwhat if\b", t) and not (q.stock is not None or q.service or q.region or q.changes)):
        return "what_if_missing"
    if q.method and _has(r"\b(?:why|reasons?|how come|than)\b", t) and _has(r"\b(?:accura\w+|errors?|wrong|worse|worst|bad|poor\w*|weak\w*|better|best|behind|used|chosen|picked|win|wins|lose|loses)\b", t):
        return "method_gap"
    if q.term and _has(r"\b(?:what(?:'s| is| are| does)|mean\w*|define|definition|explain|how is|how do you (?:calculate|work out))\b", t) and not _has(r"\bwhat if\b", t):
        return "term"
    if q.method and (q.festival or _has(r"\b(?:week(?:ly|days?|ends?)|season\w*|cycl\w+|patterns?|festivals?|festive|holidays?)\b", t)):
        return "method_patterns"
    if q.method and _has(r"\b(?:used|chosen|picked|(?:you|we|app) use)\b", t):
        return "method_used"
    if len(q.regions) >= 2 or _has(r"\b(?:which|what|best|top|each|every|all|by|per|compare)\b.{0,12}\b(?:regions?|cities|city|zones?)\b|\bwhere (?:does|do|is)\b.{0,40}\b(?:sell|sells|sold|demand)\b", t):
        return "regions"
    if len(q.products) >= 2:
        return "compare"
    if one and _has(r"\b(?:compare|versus|vs|instead of|better than|than)\b", t):
        return "compare"
    if _has(r"\b(?:which|what|best|top|each|every|per|by) categor(?:y|ies)\b", t):
        return "unclear"
    if q.festival or _has(r"\b(?:festivals?|festive|holidays?)\b", t):
        return "festival_rank" if q.festival and whole and not one else "festival"
    if not one and _has(r"\babout (?:the |your |these |all )+(?:products?|items)\b", t):
        return "list"
    if whole and not one:
        if _has(r"\b(?:list|what|which) (?:all )?(?:the )?(?:products?|items|skus?)(?: do| are| can|\?|$)(?!.*\b(?:order|risk|run|sell\w* (?:the )?(?:most|least)|need|urgent|low)\b)", t):
            return "list"
        if _has(r"\b(?:sells?|selling|sales|demand|popular|revenue|value|earn\w*|best[- ]?sell\w*|fastest)\b", t) and not _has(r"\brisk\b|\border\b|\brun", t):
            return "rank_value" if _has(r"\b(?:revenue|value|earn\w*|money)\b", t) else "rank_demand"
        if _has(r"\b(?:too much|excess|over ?stock\w*|enough|safe|fine|healthy|longest|slow\w*|do not need|don't need|no order)\b", t):
            return "rank_cover"
        return "rank_risk"
    if _has(r"\b(?:why|reasons?|what (?:drives|causes|affects|influences)|factors?|because of what)\b", t):
        return "why"
    if _has(r"\b(?:accura\w+|mape|errors?|trust|reliab\w+|how (?:good|sure|certain|confident)|which (?:model|method|algorithm)|models?|methods?|algorithms?)\b", t):
        return "accuracy"
    if _has(r"\b(?:reorder\w*|order\w*|buy|purchase|replenish\w*|po|run\w* out|safety|reorder point|rop|cover\w*|supply|shortage|short|enough|last|lasts|stock\w*|inventory|at risk|restock)\b", t) and not _has(r"\blast (?:month|year|week|\d+)\b", t):
        return "stock"
    if _has(r"\b(?:forecast\w*|predict\w*|demand|sell|sells|sold|selling|sales|expect\w*|trend\w*|how (?:much|many)|units|going up|going down|growing|revenue)\b", t) or q.days or q.month:
        return "sales"
    if _has(r"\b(?:price|cost|mrp|how much is)\b", t):
        return "price"
    if _has(r"^(?:thanks?|thank you|thx|ok|okay|great|cool|nice|got it|bye|goodbye)\b[\s!.]*(?:you|a lot|so much)?[\s!.]*$", t):
        return "thanks"
    if _has(r"\b(?:who are you|what can (?:you|i)|how (?:do|does) (?:you|this|it) work|help|are you (?:an? |the |using )?(?:ai|bot|robot|human|gemini|chatgpt|claude|llm))\b|^\W*(?:hi|hello|hey|namaste|good (?:morning|afternoon|evening))\b", t):
        return "help"
    if _has(r"^(?:tell me more|more|more details?|go on|continue|and|what about|how about|and for)\b", t) or (q.region and len(t.split()) <= 6):
        return "follow_up"
    if one:
        return "summary"
    if q.stock is not None or q.service:
        return "stock"
    if _has(r"\b(?:tell me about|summary|status|how is|how's|details|situation)\b", t) and len(t.split()) <= 8:
        return "summary"
    return "unclear"


def understand(text: str) -> Question:
    t = " ".join(text.lower().replace("’", "'").split())
    q = Question(text=text)
    q.products, q.unsure = find_products(t)
    known = {p["sku_id"] for p in PRODUCTS}
    if any(s not in known for s in q.products):
        q.unknown_product = next(s for s in q.products if s not in known)
        q.products = [s for s in q.products if s in known]
    elif not q.products:
        strange = [w for w in re.findall(r"[a-z]+", t) if _stem(w) in NOT_SOLD]
        q.unknown_product = strange[0] if strange else None
    t = re.sub(r"\bsku[\s\-#]*\d{1,3}\b", " ", t)       # so the code is not read as a number
    t = " ".join(re.sub(r"\(\s*\)", " ", _plain_numbers(t)).split())

    named = {name: m.start() for name, words in METHODS.items() if (m := re.search(words, t))}
    q.method = min(named, key=named.get, default=None)
    t = re.sub("|".join(METHODS.values()), "thismethod", t)       # a word that no rule below looks for

    q.regions = [r for r, words in REGION_WORDS.items() if _has(rf"\b(?:{words})\b", t)]
    q.region = q.regions[0] if len(q.regions) == 1 else "ALL" if _has(r"\b(?:all|whole|across) (?:of )?india\b|\ball regions\b", t) else None
    q.festival = next((f for f, words in {**FESTIVAL_WORDS, **SEASON_WORDS}.items() if _has(rf"\b(?:{words})\b", t)), None)
    q.term = next((name for name, words in TERMS.items() if _has(words, t)), q.method)
    if not q.products:
        q.category = next((c for word, c in CATEGORIES.items() if _has(rf"\b{word}s?\b", t)), None)
    _read_changes(q, t)

    ahead = re.search(r"\b(?:next|coming|first|for|in)\s+(\d+)\s*(day|week|month)s?\b", t)
    if ahead:
        q.days = int(ahead.group(1)) * {"day": 1, "week": 7, "month": 30}[ahead.group(2)]
    elif _has(r"\btomorrow\b|\btoday\b", t):
        q.days = 1
    elif _has(r"\b(?:next|this|coming) week\b", t):
        q.days = 7
    month = re.search(r"\b(january|february|april|june|july|august|september|october|november|december)\b|\b(?:in|for|next) (march|may)\b", t)
    q.month = (month.group(1) or month.group(2)) if month else None
    top = re.search(r"\b(?:top|first|worst|best) (\d{1,2})\b(?! days?| weeks?)", t)
    q.limit = int(top.group(1)) if top else None
    q.kind = _find_kind(q, t)
    if q.kind not in ("sales", "stock"):
        q.days = None
    if q.unsure and q.kind in {"off_topic", "data", "help", "thanks", "rank_risk", "rank_demand", "list"}:
        q.unsure = []
    return q
