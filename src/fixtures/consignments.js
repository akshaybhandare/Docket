import { todayIso } from '../lib/dates'

function offset(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return todayIso(d)
}

export function getFixtures() {
  return [
    {
      id: 'AT-101',
      customer: 'Meera Kapoor',
      created: '2026-12-05T12:00:00.000Z',
      deadline: offset(-3),
      archived: false,
      orders: [
        {
          id: 'o-201',
          title: 'Zari Silk Blouse',
          note: 'Deep V neckline, gold zari border on sleeves', photos: [],
          status: 'IN_PROGRESS',
          deadline: offset(-3),
        },
        {
          id: 'o-202',
          title: 'Anarkali Suit',
          note: 'Floor length, mint lining, side zip', photos: [],
          status: 'YET_TO_START',
          deadline: offset(-1),
        },
      ],
    },
    {
      id: 'AT-102',
      customer: 'Rhea Malhotra',
      created: '2026-12-04T12:00:00.000Z',
      deadline: offset(2),
      archived: false,
      orders: [
        {
          id: 'o-203',
          title: 'Lehenga Skirt',
          note: 'Heavy gota work on hem, petticoat included', photos: [],
          status: 'IN_PROGRESS',
        },
        { id: 'o-204', title: 'Dupatta', note: 'Scallop edge, match lehenga thread', photos: [], status: 'YET_TO_START' },
      ],
    },
    {
      id: 'AT-103',
      customer: 'Ayesha Rahman',
      created: '2026-12-03T12:00:00.000Z',
      deadline: offset(7),
      archived: false,
      orders: [
        { id: 'o-205', title: 'Kurta Set', note: 'Cotton, mandarin collar, pintucks', photos: [], status: 'FINISHED' },
        { id: 'o-206', title: 'Palazzo', note: 'Wide leg, elastic waist', photos: [], status: 'FINISHED' },
      ],
    },
    {
      id: 'AT-104',
      customer: 'Devika Nair',
      created: '2026-12-02T12:00:00.000Z',
      deadline: offset(13),
      archived: false,
      orders: [
        {
          id: 'o-207',
          title: 'Bridal Blouse',
          note: 'Boat neck, sheer back with button placket', photos: [],
          status: 'YET_TO_START',
          deadline: offset(10),
        },
        { id: 'o-208', title: 'Saree Petticoat', note: '6 panels, drawstring', photos: [], status: 'YET_TO_START' },
      ],
    },
  ]
}
