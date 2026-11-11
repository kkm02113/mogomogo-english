import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { resolve, join } from 'node:path';
import {
  CANDIDATE_MODELS,
  ensureEvaluationReady,
  prepareRuns,
  publicRun,
  scoreSummary,
} from './evaluation-core.mjs';
import { buildGenerationMessages } from '../lib/generation/prompt.ts';
import { generateQuestions } from '../lib/generation/provider.ts';
import { parseQuestions } from '../lib/exam.ts';

const args = process.argv.slice(2);
const value = (flag) => {
  const index = args.indexOf(flag);
  return index < 0 ? null : args[index + 1];
};
const output = resolve(value('--out') || 'outputs/model-evaluation');

async function main() {
  if (value('--scores')) {
    const rows = (await readFile(resolve(value('--scores')), 'utf8'))
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((line) => {
        const [
          passageId,
          candidate,
          reviewer,
          wrongAnswer,
          multipleValid,
          unsupportedEvidence,
          distractorPlausibility,
          editMinutes,
          adopted,
        ] = line.split(',');
        if (
          !passageId ||
          !candidate ||
          !reviewer ||
          [
            wrongAnswer,
            multipleValid,
            unsupportedEvidence,
            distractorPlausibility,
            editMinutes,
            adopted,
          ].some((value) => value === undefined || value === '')
        )
          throw new Error('모든 교사 채점 칸을 작성한 뒤 집계해 주세요.');
        return {
          passageId,
          candidate,
          reviewer,
          wrongAnswer: Number(wrongAnswer),
          multipleValid: Number(multipleValid),
          unsupportedEvidence: Number(unsupportedEvidence),
          distractorPlausibility: Number(distractorPlausibility),
          editMinutes: Number(editMinutes),
          adopted: Number(adopted),
        };
      });
    if (!rows.length) throw new Error('채점 결과가 없습니다.');
    const aliases = JSON.parse(await readFile(join(output, 'private-model-key.json'), 'utf8'));
    await writeFile(
      join(output, 'scored-summary.json'),
      JSON.stringify({ byCandidate: scoreSummary(rows), modelKey: aliases }, null, 2),
      { mode: 0o600 },
    );
    process.stdout.write(`점수 집계: ${join(output, 'scored-summary.json')}\n`);
    return;
  }
  if (!args.includes('--confirm-rights'))
    throw new Error('평가 지문의 사용·AI 전송 권한을 확인하려면 --confirm-rights를 명시하세요.');
  const inputPath = value('--input');
  if (!inputPath) throw new Error('--input 지문 JSON 파일이 필요합니다.');
  const passages = JSON.parse(await readFile(resolve(inputPath), 'utf8'));
  ensureEvaluationReady(process.env.OPENROUTER_API_KEY, passages);
  const { runs, aliases } = prepareRuns(passages, CANDIDATE_MODELS, randomBytes(4).readUInt32LE(0));
  await mkdir(output, { recursive: true });
  await writeFile(join(output, 'private-model-key.json'), JSON.stringify(aliases, null, 2), {
    mode: 0o600,
  });
  await writeFile(join(output, 'blind-candidates.jsonl'), '');
  const scores = [
    'passage_id,candidate,reviewer,wrong_answer,multiple_valid,unsupported_evidence,distractor_plausibility,edit_minutes,adopted',
  ];
  for (const run of runs) {
    const messages = buildGenerationMessages({
      passage: run.input.passage,
      types: run.input.types,
      difficulty: run.input.difficulty,
      count: run.input.count,
      references: run.input.references || [],
    });
    const content = await generateQuestions(messages, run.model);
    const questions = parseQuestions(content, run.input.count, run.input.types);
    await appendFile(
      join(output, 'blind-candidates.jsonl'),
      JSON.stringify(publicRun({ ...run, output: questions })) + '\n',
    );
    for (const reviewer of ['teacher-1', 'teacher-2'])
      scores.push(`${run.passageId},${run.candidate},${reviewer},,,,,,`);
  }
  await writeFile(join(output, 'scores-template.csv'), scores.join('\n') + '\n');
  process.stdout.write(`익명 문항과 교사 채점표: ${output}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : '평가 실패'}\n`);
  process.exitCode = 1;
});
