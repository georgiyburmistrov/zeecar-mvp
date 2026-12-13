# Утверждённая логическая модель данных

Версия 1.0. Модель утверждена пользователем. Типы SQL используются для описания логической схемы, а не для создания физической БД: MVP хранит JSON в LocalStorage. Дополнительные поля не добавлять.

```plantuml
@startuml
entity deals {
    id : uuid <<PK>>
    title : varchar(255)
    vin : char(17)
    delivery_city : varchar(100)
    scheduled_date : date
    status : enum <<ACTIVE, HOLD, CANCELLED, COMPLETED>>
    created_at : timestamp
    updated_at : timestamp
}
entity logistics_requests {
    id : uuid <<PK>>
    deal_id : uuid <<FK, UNIQUE>>
    status : enum <<NEW, IN_PROGRESS, COMPLETED>>
    created_at : timestamp
    updated_at : timestamp
    accepted_at : timestamp <<NULLABLE>>
    completed_at : timestamp <<NULLABLE>>
    change_pending : boolean <<DEFAULT FALSE>>
}
logistics_requests |o--|| deals
@enduml
```

## Словарь данных

| Сущность / поле | Формат в JavaScript | Ограничения |
|---|---|---|
| deals.id | string UUID | PK, уникальный, неизменяемый |
| deals.title | string | 1–255 символов |
| deals.vin | string | 17 символов, допустимые символы VIN, не UNIQUE |
| deals.delivery_city | string | 1–100 символов после trim |
| deals.scheduled_date | string | YYYY-MM-DD, календарная дата |
| deals.status | string | ACTIVE, HOLD, CANCELLED, COMPLETED |
| deals.created_at | string | ISO 8601 UTC timestamp |
| deals.updated_at | string | ISO 8601 UTC timestamp |
| logistics_requests.id | string UUID | PK, уникальный, неизменяемый |
| logistics_requests.deal_id | string UUID | FK на deals.id, UNIQUE, неизменяемый |
| logistics_requests.status | string | NEW, IN_PROGRESS, COMPLETED |
| logistics_requests.created_at | string | ISO 8601 UTC timestamp |
| logistics_requests.updated_at | string | ISO 8601 UTC timestamp |
| logistics_requests.accepted_at | string / null | null в NEW, timestamp после принятия |
| logistics_requests.completed_at | string / null | timestamp только в COMPLETED |
| logistics_requests.change_pending | boolean | по умолчанию false, true только в IN_PROGRESS |

Все поля обязательны в JSON; два nullable-поля присутствуют со значением null до соответствующего перехода. Отношение 1:0..1 обеспечивается проверками JavaScript; LocalStorage не поддерживает PK, FK, UNIQUE самостоятельно. UUID генерировать через crypto.randomUUID() в поддерживаемом безопасном контексте (localhost/HTTPS). Даты действия формируются new Date().toISOString(); сегодняшнюю календарную дату для расчёта просрочки вычислять в локальной зоне браузера, не обрезать UTC timestamp.

## Хранение

Создание сделок из интерфейса использует существующую сущность `deals` и поля, перечисленные ниже; схема и количество сущностей не меняются. Операция добавляет запись `ACTIVE` с UUID и timestamps, не создавая запись `logistics_requests`.

Один ключ: `zeecar_mvp_v1`. Пример JSON (даты и UUID вымышленные):

```json
{
  "deals": [
    {
      "id": "00000000-0000-4000-8000-000000000001",
      "title": "Демо-сделка 001",
      "vin": "XTA00000000000001",
      "delivery_city": "Казань",
      "scheduled_date": "2026-12-16",
      "status": "ACTIVE",
      "created_at": "2026-12-13T16:00:00Z",
      "updated_at": "2026-12-13T16:00:00Z"
    }
  ],
  "logistics_requests": [
    {
      "id": "00000000-0000-4000-8000-000000000101",
      "deal_id": "00000000-0000-4000-8000-000000000001",
      "status": "NEW",
      "created_at": "2026-12-13T16:10:00Z",
      "updated_at": "2026-12-13T16:10:00Z",
      "accepted_at": null,
      "completed_at": null,
      "change_pending": false
    }
  ]
}
```

Этот пример иллюстрирует структуру, а не начальное состояние тестов. При отображении заявки использовать поиск сделки по deal_id, без сохранения производного объекта в LocalStorage. Просрочка и состояние передачи — вычисляемые признаки.

## Начальное демо-состояние

`seed.js` создаёт 6 активных вымышленных сделок и 4 связанные заявки. Даты рассчитываются относительно локального дня и фиксируются при инициализации/сбросе. UUID тестовых сделок детерминированы; ID заявок также могут быть фиксированными UUID. Все VIN уникальны в демо, но уникальность VIN не является правилом модели.

| Сделка / название | VIN | Город | Дата относительно сегодня | Заявка |
|---|---|---|---|---|
| 001 — Тестовая передача | XTA00000000000001 | Казань | +3 дня | отсутствует |
| 002 — Ожидает передачи | XTA00000000000002 | Самара | +5 дней | отсутствует |
| 003 — Ожидает принятия | XTA00000000000003 | Ульяновск | +2 дня | NEW |
| 004 — В работе | XTA00000000000004 | Москва | +4 дня | IN_PROGRESS |
| 005 — Просроченная | XTA00000000000005 | Пермь | −1 день | IN_PROGRESS |
| 006 — Передана | XTA00000000000006 | Уфа | −2 дня | COMPLETED |

Все change_pending = false. Seed timestamps должны быть согласованы с жизненным циклом: создание ≤ принятие ≤ завершение; нужные timestamps null. Например, создать исторические сделки 7 дней назад, заявки 6 дней назад, принятие 5 дней назад, завершение 2 дня назад. У незавершённых заявок completed_at = null. При перезагрузке не пересчитывать seed-даты, только вычисляемые признаки просрочки.

Начальный мониторинг в день сброса: всего 6, не передано 2, ожидают принятия 1, в работе 2, завершено 1, просрочено 1, требуют ознакомления 0.
