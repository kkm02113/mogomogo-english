import type { Exam, Question } from './exam';
export const samplePassage = `When a small library in a busy city closed, the empty space in front of it soon filled with litter. Most neighbors simply walked past. One day, a local teacher named Mina placed three pots of flowers near the entrance. She added a sign that read, “A little care can change a place.” At first, only a few people noticed. But within a week, a retired gardener brought more plants, and two students offered to water them.

As the garden grew, people began to spend time there. They exchanged books, shared stories, and made plans to clean the nearby street. The project did not start with a large budget or an official organization. It began with one person's small action. The neighbors discovered that caring for a shared space could also help them care for one another. Their experience suggests that meaningful change does not always require a perfect plan; sometimes, it only requires someone to take the first step.`;
export function createSampleExam(): Exam {
  const items: Omit<Question, 'id' | 'reviewed'>[] = [
    {
      type: 'topic',
      prompt: '다음 글의 주제로 가장 적절한 것은?',
      passage: samplePassage,
      choices: [
        'Why every city needs a larger library',
        'How a small action can bring a community together',
        'The importance of professional gardening skills',
        'Why public spaces require strict rules',
        'How community gardens attract international tourists',
      ],
      answer: '2',
      explanation:
        '한 사람의 작은 행동이 이웃의 참여와 공동체의 변화를 이끌어 냈다는 것이 글의 핵심이다.',
      evidence: "It began with one person's small action.",
    },
    {
      type: 'grammar',
      prompt: '다음 글의 번호가 표시된 부분 중 어법상 틀린 것은?',
      passage:
        'The neighbors ① were worried about the empty space. One day, Mina ② decide to put flowers near the entrance. As the garden ③ grew, people began to gather there. The space ④ became a place for sharing books and stories. Her small action ⑤ helped the whole community.',
      choices: ['were', 'decide', 'grew', 'became', 'helped'],
      answer: '2',
      explanation: '과거에 일어난 사건을 서술하므로 decide를 과거형 decided로 고쳐야 한다.',
      evidence: 'One day, Mina decide to put flowers near the entrance.',
    },
    {
      type: 'order',
      prompt: '주어진 글 다음에 이어질 글의 순서로 가장 적절한 것은?',
      passage:
        'A teacher placed three pots of flowers near an empty library.\n\n(A) As the garden grew, it became a place where neighbors exchanged books and shared stories.\n\n(B) Looking back on these changes, they realized that caring for a shared space had helped them care for one another.\n\n(C) Within a week, a retired gardener brought more plants, and two students offered to water them.',
      choices: [
        '(A) – (B) – (C)',
        '(B) – (A) – (C)',
        '(B) – (C) – (A)',
        '(C) – (A) – (B)',
        '(C) – (B) – (A)',
      ],
      answer: '4',
      explanation:
        '화분을 놓은 뒤 이웃이 참여하고(C), 정원이 교류 공간으로 성장한 다음(A), 변화를 돌아보는 흐름(B)이 자연스럽다.',
      evidence: 'Within a week → As the garden grew → Looking back on these changes',
    },
    {
      type: 'content',
      prompt: '다음 글의 내용과 일치하지 않는 것은?',
      passage: samplePassage,
      choices: [
        'The library had closed before Mina placed the flowers.',
        'Two students volunteered to water the plants.',
        'The project began with a large official budget.',
        'Neighbors shared books and stories in the garden.',
        'The shared space helped neighbors connect with one another.',
      ],
      answer: '3',
      explanation: '글에서는 이 활동이 큰 예산이나 공식 조직으로 시작되지 않았다고 명시한다.',
      evidence: 'The project did not start with a large budget or an official organization.',
    },
    {
      type: 'bracket',
      prompt: '다음 문장에서 주어 역할을 하는 동명사구를 괄호로 묶으시오.',
      passage: 'Caring for a shared space can help people care for one another.',
      choices: [],
      answer: '(Caring for a shared space) can help people care for one another.',
      explanation:
        'Caring for a shared space 전체가 동명사구이며 문장의 주어이다. can help는 동사 부분이다.',
      evidence: 'Caring for a shared space',
    },
    {
      type: 'writing',
      prompt: '글의 핵심 메시지를 영어 10~20단어의 한 문장으로 쓰시오.',
      passage: samplePassage,
      choices: [],
      answer:
        'A small act of care can inspire neighbors to work together and strengthen their community.',
      explanation:
        '작은 행동이 이웃의 참여와 공동체의 변화를 이끈다는 의미를 담으면 인정한다. 예시 답안은 15단어이다.',
      evidence:
        'meaningful change does not always require a perfect plan; sometimes, it only requires someone to take the first step.',
    },
  ];
  return {
    id: crypto.randomUUID(),
    title: '작은 행동이 만드는 변화',
    passage: samplePassage,
    difficulty: '보통',
    questions: items.map((q) => ({ ...q, id: crypto.randomUUID(), reviewed: false })),
    createdAt: new Date().toISOString(),
    sample: true,
  };
}
