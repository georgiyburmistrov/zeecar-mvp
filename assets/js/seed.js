const DEAL_IDS = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
  "00000000-0000-4000-8000-000000000004",
  "00000000-0000-4000-8000-000000000005",
  "00000000-0000-4000-8000-000000000006",
];

const REQUEST_IDS = [
  "00000000-0000-4000-8000-000000000103",
  "00000000-0000-4000-8000-000000000104",
  "00000000-0000-4000-8000-000000000105",
  "00000000-0000-4000-8000-000000000106",
];

function localDateOffset(offset, date) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
  const year = result.getFullYear();
  const month = String(result.getMonth() + 1).padStart(2, "0");
  const day = String(result.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function timestampOffset(days, now) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

export function createSeedData(now = new Date()) {
  const createdAt = timestampOffset(7, now);
  const deals = [
    ["Тестовая передача", "Казань", 3],
    ["Ожидает передачи", "Самара", 5],
    ["Ожидает принятия", "Ульяновск", 2],
    ["В работе", "Москва", 4],
    ["Просроченная", "Пермь", -1],
    ["Передана", "Уфа", -2],
  ].map(([title, delivery_city, dayOffset], index) => ({
    id: DEAL_IDS[index],
    title: `Демо-сделка 00${index + 1} — ${title}`,
    vin: `XTA0000000000000${index + 1}`,
    delivery_city,
    scheduled_date: localDateOffset(dayOffset, now),
    status: "ACTIVE",
    created_at: createdAt,
    updated_at: createdAt,
  }));

  const request = (index, dealIndex, status, createdDays, acceptedDays, completedDays) => {
    const created = timestampOffset(createdDays, now);
    const accepted = acceptedDays === null ? null : timestampOffset(acceptedDays, now);
    const completed = completedDays === null ? null : timestampOffset(completedDays, now);
    return {
      id: REQUEST_IDS[index],
      deal_id: DEAL_IDS[dealIndex],
      status,
      created_at: created,
      updated_at: completed ?? accepted ?? created,
      accepted_at: accepted,
      completed_at: completed,
      change_pending: false,
    };
  };

  return {
    deals,
    logistics_requests: [
      request(0, 2, "NEW", 6, null, null),
      request(1, 3, "IN_PROGRESS", 6, 5, null),
      request(2, 4, "IN_PROGRESS", 6, 5, null),
      request(3, 5, "COMPLETED", 6, 5, 2),
    ],
  };
}