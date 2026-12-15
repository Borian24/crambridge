export const dashboardPreview = {
  metrics: [
    { label: 'November Earnings (Net)', value: '1,840.00 PLN', detail: '+14% vs last month' },
    { label: 'Upcoming Lessons', value: '5 Sessions', detail: 'Next: Thu, Dec 3 at 17:00' },
    { label: 'Resource Downloads', value: '142 Sales', detail: '+18 this month' },
    { label: 'Tutor Rating & Completion', value: '4.9 ★ (32)', detail: '98% completion rate' },
  ],
  sessions: [
    {
      name: 'Alex Majewski', initials: 'AM', subject: 'Mathematics',
      offer: 'High School & University Calculus / Linear Algebra',
      time: 'Thu, Dec 3, 2026 · 17:00–18:00', price: '85.00 PLN',
      topic: 'Derivatives, chain rule, and limit proofs',
    },
    {
      name: 'Marek Kowalczyk', initials: 'MK', subject: 'Mathematics',
      offer: 'High School & University Calculus / Linear Algebra',
      time: 'Fri, Dec 4, 2026 · 16:00–17:00', price: '85.00 PLN', topic: null,
    },
  ],
  payout: { balance: '618.16 PLN', account: 'PL •••• 4821' },
  review: {
    rating: 5, label: 'Marek K. · University Calculus', date: 'Nov 2026', count: 32,
    comment: 'Clear explanations before my midterm. Passed with 4.5!',
  },
};
