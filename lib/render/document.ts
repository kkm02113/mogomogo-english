import { examV2Schema, type ExamV2 } from '../domain/exam-v2.ts';
import { effectiveSegments } from '../domain/question-body.ts';
import type { QuestionV2 } from '../question-types/index.ts';
import { isVisualQuestionType } from '../question-types/visual-data.ts';
import { isSchoolModel } from '../school/assessment-kind.ts';
import { layoutProfileSchema, neutralPrintTextSchema, type LayoutProfile } from './profile.ts';
import { segmentRuns, samePlainBody } from './segments.ts';
import { schoolPassageRuns } from './school-passage.ts';
import type {
  RenderBlock,
  RenderDocument,
  RenderParagraph,
  RenderRun,
  RenderTextRole,
  RenderVariant,
} from './types.ts';

const paragraph = (role: RenderTextRole, text: string): RenderParagraph => ({
  role,
  runs: [{ text }],
});
function labeledLines(role: RenderTextRole, label: string, lines: string[]): RenderParagraph {
  const runs: RenderRun[] = [{ text: label, bold: true }];
  for (const line of lines) runs.push({ text: '', break: 'line' }, { text: line });
  return { role, runs };
}

const hasPassageBody = (question: QuestionV2) =>
  question.typeId !== 'order' &&
  question.typeId !== 'long_order' &&
  !isVisualQuestionType(question.typeId);

function questionParagraphs(
  question: QuestionV2,
  number: number,
  exam: ExamV2,
  variant: RenderVariant,
  profile: LayoutProfile,
  omitCommon: boolean,
  school: boolean,
): RenderParagraph[] {
  const passage = exam.passages.find((item) => item.id === question.passageId);
  const assessment = question.typeId === 'legacy' ? question.assessment : undefined;
  const stem = assessment
    ? `[${assessment.kind === 'short' ? '단답형' : '서술형'}] ${question.stem}`
    : question.stem;
  const paragraphs: RenderParagraph[] = [
    {
      ...paragraph('stem', stem),
      number,
      ...(profile.points.format !== 'none' ? { points: question.points } : {}),
    },
  ];
  if (question.typeId === 'chart') {
    const { chart } = question.data;
    paragraphs.push({
      role: 'chart',
      runs: [],
      data: {
        ...chart,
        rows: chart.rows.map((row) => ({ ...row, displayValue: String(row.value) })),
      },
    });
  } else if (question.typeId === 'notice_mismatch' || question.typeId === 'notice_match') {
    paragraphs.push({ role: 'notice', runs: [], data: question.data.notice });
  } else {
    if (question.given !== undefined) paragraphs.push(paragraph('given', question.given));
    if (hasPassageBody(question) && !omitCommon)
      paragraphs.push({ role: 'body', runs: segmentRuns(effectiveSegments(question, passage)) });
    for (const part of question.parts || [])
      paragraphs.push({
        role: 'part',
        runs: [{ text: `(${part.label}) ` }, ...segmentRuns(part.segments)],
      });
    if (question.data?.summary)
      paragraphs.push({ role: 'summary', runs: segmentRuns(question.data.summary, 'upper') });
  }
  if (assessment?.conditions.length)
    paragraphs.push(
      labeledLines(
        'given',
        '조건',
        assessment.conditions.map((condition, i) => `${i + 1}. ${condition}`),
      ),
    );
  const choices = question.choices.map((choice, index) => {
    const marker =
      profile.choices.marker === 'circled'
        ? '①②③④⑤'[index]
        : profile.choices.marker === 'alpha'
          ? 'ABCDE'[index]
          : `(${index + 1})`;
    return { marker, choice };
  });
  if (question.typeId === 'chart') {
    paragraphs.push(
      paragraph('body', choices.map(({ marker, choice }) => `${marker} ${choice}`).join(' ')),
    );
  } else {
    for (const { marker, choice } of choices)
      paragraphs.push(
        school
          ? { ...paragraph('choice', choice), choiceMarker: marker }
          : paragraph('choice', `${marker} ${choice}`),
      );
  }
  if (!question.choices.length)
    paragraphs.push({
      ...paragraph('answer', ''),
      ...(assessment ? { answerLines: assessment.kind === 'short' ? 1 : 2 } : {}),
    });
  for (const gloss of question.glosses || [])
    paragraphs.push(paragraph('gloss', `* ${gloss.term}: ${gloss.meaning}`));
  if (variant === 'teacher') {
    paragraphs.push(paragraph('teacher', `정답: ${question.answer}`));
    if (assessment?.rubric.length)
      paragraphs.push(
        labeledLines(
          'teacher',
          '채점 기준',
          assessment.rubric.map(({ points, criterion }) => `[${points}점] ${criterion}`),
        ),
      );
    paragraphs.push(paragraph('teacher', `해설: ${question.explanation}`));
    for (const item of question.evidence)
      paragraphs.push(paragraph('teacher', `근거: ${item.quote}`));
  }
  return paragraphs;
}

export function prepareRenderDocument(
  input: ExamV2,
  variant: RenderVariant,
  inputProfile: LayoutProfile,
): RenderDocument {
  const exam = examV2Schema.parse(input);
  const profile = layoutProfileSchema.parse(inputProfile);
  neutralPrintTextSchema.parse(exam.title);
  neutralPrintTextSchema.parse(exam.settings.academyName);
  if (!['student', 'answer-key', 'teacher'].includes(variant))
    throw new Error('INVALID_RENDER_VARIANT');
  const number = (index: number) =>
    exam.questions[index].number ?? exam.settings.startNumber + index;
  const schoolExam = isSchoolModel(exam.generation?.model);
  const school = schoolExam && profile.family === 'worksheet' && profile.source.pages === 0;
  const document: RenderDocument = {
    title: exam.title,
    ...(school ? { school: true } : {}),
    headerValues: {
      academyName: exam.settings.academyName,
      grade: String(exam.settings.grade),
      subject: '영어',
      round: String(exam.settings.round),
      title: exam.title,
    },
    blocks: [],
    answers:
      variant === 'student'
        ? []
        : exam.questions.map((q, index) => ({ number: number(index), answer: String(q.answer) })),
  };
  if (variant === 'answer-key') return document;
  const shownGroups = new Set<string>();
  let previousGroup: string | undefined;
  exam.questions.forEach((question, index) => {
    const group = exam.groups.find((item) => item.questionIds.includes(question.id));
    const passage = exam.passages.find((item) => item.id === group?.passageId);
    const usesSharedBody = (member: QuestionV2) =>
      passage &&
      hasPassageBody(member) &&
      ((schoolExam && !member.segments) ||
        samePlainBody(effectiveSegments(member, passage), passage.segments));
    const common =
      group &&
      passage &&
      (schoolExam ||
        exam.questions.some(
          (member) => group.questionIds.includes(member.id) && usesSharedBody(member),
        ));
    const continuing = group && previousGroup === group.id;
    const block: RenderBlock = continuing
      ? document.blocks[document.blocks.length - 1]
      : { id: group ? `${group.id}:${question.id}` : question.id, group: !!group, paragraphs: [] };
    if (!continuing) document.blocks.push(block);
    if (group && !shownGroups.has(group.id)) {
      const numbers = exam.questions.flatMap((q, i) =>
        group.questionIds.includes(q.id) ? [number(i)] : [],
      );
      const consecutive = numbers.every((value, i) => i === 0 || value === numbers[i - 1] + 1);
      const range =
        numbers.length > 1 && consecutive ? `${numbers[0]}~${numbers.at(-1)}` : numbers.join(', ');
      block.paragraphs.push(paragraph('group', `[${range}] ${group.instruction}`));
      if (common && passage) {
        const plain = passage.segments.every((segment) => !segment.mark && !segment.style);
        const runs =
          school && plain
            ? schoolPassageRuns(passage.segments.map(({ text }) => text).join(''))
            : segmentRuns(passage.segments);
        block.paragraphs.push({ role: 'body', runs });
      }
      shownGroups.add(group.id);
    }
    const omit = !!(common && usesSharedBody(question));
    block.paragraphs.push(
      ...questionParagraphs(question, number(index), exam, variant, profile, omit, school),
    );
    previousGroup = group?.id;
  });
  return document;
}
