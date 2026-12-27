/**
 * Finds a post that calls a named person a cheater, so a report can take it down right away. The
 * owner still sees it on the Owner page and can put it back.
 */
const CHEAT =
  /\b(?:cheat(?:s|er|ers|ing|ed)?|hack(?:s|er|ers|ing)|aim ?bot(?:s|ter|ting)?|wall ?hack(?:s|er|ing)?|ddos(?:s?er|s?ing|ed)?|xim(?:mer|ming)?|cronus|lag ?switch(?:er|ing)?)\b/i;
/** Bungie names (Name#1234), @names, links to a profile */
const NAMED =
  /[^\s#]{1,26}#\d{3,4}(?!\d)|(?<![\w.])@[\p{L}\p{N}_.-]{2,}|\/(?:Profile|creators)\/\d/iu;
/** "SomeName is a cheater", "report SomeName, he cheats", "cheater: SomeName" */
const ORDINARY =
  /^(?:it|this|that|he|she|they|who|what|everyone|everybody|someone|somebody|anyone|nobody|bungie|he's|there|the|a|an|my|your|our|their|and|or|but|if|when|gun|weapon|build|exotic|boss|enemy|game|which|people|players?|guys?|team|you|i|we|for|on|in|with|no|not|feels?|like|almost|basically|just|really|honestly|perk|combo|loadout)$/i;
const SUBJECT =
  /(?<![\p{L}\p{N}_])([\p{L}\p{N}_-]{3,26}) (?:is|was|are|be|keeps?|has been|got caught|must be)(?: \p{L}+){0,2} (?:cheat|hack|aim ?bot|ddos|xim|cronus|lag ?switch)/giu;
const POINTED =
  /\b(?:cheater|hacker|aimbotter|report)(?: (?:named|called|is|player))?:? ([\p{L}\p{N}_-]{3,26})/giu;

export function accuses(text) {
  // "Cheat code" and "cheat sheet" are about a build
  const t = String(text ?? '').replace(/\bcheat (?:codes?|sheets?|death)\b/gi, '');
  if (!CHEAT.test(t)) {
    return false;
  }
  return (
    NAMED.test(t) ||
    [...t.matchAll(SUBJECT), ...t.matchAll(POINTED)].some(([, w]) => !ORDINARY.test(w))
  );
}
