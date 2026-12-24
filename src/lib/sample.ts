import type { NewHouse } from './types'

export const sampleHouse: NewHouse = {
  name: '14 Alder Street',
  rent: 2950,
  rooms: [
    { name: 'Front room', size: 210, features: ['balcony', 'light'] },
    { name: 'Garden room', size: 165, features: ['closet'] },
    { name: 'Attic', size: 150, features: ['bath'] },
    { name: 'Box room', size: 90, features: [] },
  ],
  people: ['Maya', 'Theo', 'Priya', 'Sam'],
}

/** What each person says each room is worth. Sam's line is only used on the front page. */
export const sampleWorth = [
  [1080, 820, 700, 350],
  [980, 760, 860, 350],
  [900, 720, 930, 400],
  [860, 780, 740, 570],
]
