const emptyExplanation = {
  summary: 'Select or paste a confusing part to explain it.',
  keyIdea: 'The scanner will pull out the main idea and restate it simply.',
  example: 'Examples appear here when there is enough text to work with.',
  questions: [],
};

function cleanExcerpt(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function firstSentence(text) {
  const cleaned = cleanExcerpt(text);
  const sentence = cleaned.match(/[^.!?]+[.!?]?/);
  return sentence ? sentence[0].trim() : cleaned;
}

function trimWords(text, limit) {
  const words = cleanExcerpt(text).split(' ').filter(Boolean);
  if (words.length <= limit) return words.join(' ');
  return `${words.slice(0, limit).join(' ')}...`;
}

export function generateMockExplanation(text, mode = 'beginner') {
  const excerpt = cleanExcerpt(text);
  if (!excerpt) return emptyExplanation;

  const words = excerpt.split(' ').filter(Boolean);
  const uniqueTerms = Array.from(
    new Set(
      words
        .map((word) => word.toLowerCase().replace(/[^a-z0-9-]/g, ''))
        .filter((word) => word.length > 5)
    )
  ).slice(0, 4);
  const hasCause = /\b(because|therefore|since|so that|results? in|leads? to|causes?)\b/i.test(excerpt);
  const hasCompare = /\b(however|although|whereas|unlike|similar|different|compare)\b/i.test(excerpt);
  const mainSentence = firstSentence(excerpt);
  const isBeginner = mode === 'beginner';
  const isDetailed = mode === 'detailed';
  const isShort = mode === 'short';

  return {
    summary: isBeginner
      ? `In simple words: ${trimWords(mainSentence, 18)}`
      : isShort
        ? trimWords(mainSentence, 14)
        : `This section is mainly about ${trimWords(mainSentence, isDetailed ? 34 : 24)}`,
    keyIdea: hasCause
      ? `Key idea: look for the cause-and-effect link. Ask what starts the process and what changes because of it.${isDetailed ? ' Then write the chain as: cause, process, result.' : ''}`
      : hasCompare
        ? `Key idea: this part is comparing ideas. Separate what is the same from what is different.${isDetailed ? ' A two-column comparison table would make this clearer.' : ''}`
        : uniqueTerms.length
          ? `Key idea: focus on these terms first: ${uniqueTerms.join(', ')}. Once those are clear, the sentence becomes easier to unpack.`
          : 'Key idea: identify the subject, then ask what the sentence says about it.',
    example: isBeginner
      ? 'Example: Treat it like a teacher saying, "This is the thing, this is what it does, and this is why it matters."'
      : isDetailed
        ? `Step-by-step: 1. Name the topic. 2. Define ${uniqueTerms[0] || 'the hard word'}. 3. Connect it to the sentence. 4. Make one practice question from it.`
        : `Example: If the highlighted text were a flashcard, the front could ask "What is ${uniqueTerms[0] || 'the main idea'}?" and the back would explain it in one sentence.`,
    questions: [
      `What is the main point of "${trimWords(mainSentence, 8)}"?`,
      hasCause ? 'What caused the result in this section?' : 'Which word or phrase is most important here?',
      'How would I explain this to a classmate in one sentence?',
    ],
    provider: 'Mock AI',
  };
}

export async function explainConfusingText({ text, mode }) {
  return generateMockExplanation(text, mode);
}
