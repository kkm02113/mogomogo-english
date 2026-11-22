import { registry } from '../../question-types/index.ts';
import type { ChartData, NoticeData } from '../../question-types/visual-data.ts';

export function mockVisualQuestion(typeId: 'chart' | 'notice_match' | 'notice_mismatch') {
  if (typeId === 'chart') {
    const chart: ChartData = {
      title: 'Visits to the Community Reading Room',
      unit: 'visits',
      rows: [
        { label: 'Monday', value: 18 },
        { label: 'Tuesday', value: 24 },
        { label: 'Wednesday', value: 33 },
        { label: 'Thursday', value: 41 },
      ],
    };
    return {
      stem: registry.chart.stemTemplate,
      data: { chart },
      choices: [
        'Thursday had 80 visits.',
        'Monday had fewer than 20 visits.',
        'Tuesday recorded 24 visits.',
        'Wednesday had more visits than Tuesday.',
        'Monday had the fewest visits.',
      ],
      explanation: '목요일 방문 횟수는 도표에 41회로 표시되어 있습니다.',
      quote: 'Thursday: 41 visits',
    };
  }

  const mismatch = typeId === 'notice_mismatch';
  const event = mismatch ? 'Community Repair Workshop' : 'Riverside Story Walk';
  const notice: NoticeData = {
    title: event,
    items: mismatch
      ? [
          { label: 'Day', value: 'Saturday' },
          { label: 'Time', value: '10:00 a.m.' },
          { label: 'Place', value: 'Maple Room' },
          { label: 'Fee', value: 'Free' },
          { label: 'Bring', value: 'One small item' },
        ]
      : [
          { label: 'Day', value: 'Friday' },
          { label: 'Time', value: '4:00 p.m.' },
          { label: 'Meet', value: 'North Gate' },
          { label: 'Length', value: '30 minutes' },
          { label: 'Bring', value: 'A water bottle' },
        ],
  };
  return {
    stem: registry[typeId].stemTemplate.replace('{행사}', event),
    data: { notice },
    choices: mismatch
      ? [
          '일요일에 열린다.',
          '오전 10시에 시작한다.',
          '메이플룸에서 열린다.',
          '참가비는 무료다.',
          '작은 물건 하나를 가져와야 한다.',
        ]
      : [
          '금요일에 열린다.',
          '오전 9시에 시작한다.',
          '남쪽 출입구에서 모인다.',
          '한 시간 동안 진행된다.',
          '필기구를 준비해야 한다.',
        ],
    explanation: mismatch
      ? '안내문에 행사는 토요일에 열린다고 되어 있습니다.'
      : '안내문에 행사는 금요일에 열린다고 되어 있습니다.',
    quote: mismatch ? 'Day: Saturday' : 'Day: Friday',
  };
}
