const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const exact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export const dollars = (d: number) => whole.format(d)
/** Cents, without ".00" on round amounts, and with a true minus sign. */
export const cents = (c: number) => (c % 100 === 0 ? whole : exact).format(c / 100).replace('-', '−')
