/**
 * Unit tests for ICS calendar generation
 */

const ics = require("ics");
const { v4: uuidv4 } = require("uuid");

describe("Calendar Integration (ICS Generation)", () => {
	describe("ICS Event Creation", () => {
		test("should create ICS event from todo item with deadline", () => {
			const item = {
				id: uuidv4(),
				text: "Important meeting",
				deadline: "2025-10-15T14:00:00.000Z",
				checked: false
			};

			const deadline = new Date(item.deadline);
			const icsEvent = {
				uid: item.id,
				title: item.text,
				start: [
					deadline.getFullYear(),
					deadline.getMonth() + 1,
					deadline.getDate(),
					deadline.getHours(),
					deadline.getMinutes()
				],
				startInputType: "local",
				startOutputType: "local",
				categories: ["Work", "TODO"],
				status: "CONFIRMED",
				busyStatus: "FREE",
				description: "Todo from Work"
			};

			expect(icsEvent.uid).toBe(item.id);
			expect(icsEvent.title).toBe(item.text);
			expect(icsEvent.start).toHaveLength(5);
			expect(icsEvent.categories).toContain("TODO");
		});

		test("should generate valid ICS content with one event", (done) => {
			const event = {
				uid: uuidv4(),
				title: "Test Task",
				start: [2025, 10, 15, 14, 0],
				categories: ["TODO"],
				status: "CONFIRMED",
				busyStatus: "FREE"
			};

			ics.createEvents([event], (error, value) => {
				if (error) {
					console.log("ICS Error:", error);
				}
				expect(error).toBeFalsy();
				expect(value).toContain("BEGIN:VCALENDAR");
				expect(value).toContain("END:VCALENDAR");
				expect(value).toContain("BEGIN:VEVENT");
				expect(value).toContain("END:VEVENT");
				expect(value).toContain("SUMMARY:Test Task");
				done();
			});
		});

		test("should generate valid ICS content with multiple events", (done) => {
			const events = [
				{
					uid: uuidv4(),
					title: "Task 1",
					start: [2025, 10, 15, 14, 0],
					categories: ["TODO"]
				},
				{
					uid: uuidv4(),
					title: "Task 2",
					start: [2025, 10, 16, 10, 30],
					categories: ["TODO"]
				}
			];

			ics.createEvents(events, (error, value) => {
				if (error) {
					console.log("ICS Error:", error);
				}
				expect(error).toBeFalsy();
				expect(value).toContain("SUMMARY:Task 1");
				expect(value).toContain("SUMMARY:Task 2");

				// Count the number of events
				const eventCount = (value.match(/BEGIN:VEVENT/g) || []).length;
				expect(eventCount).toBe(2);

				done();
			});
		});
	});

	describe("Event Filtering", () => {
		test("should only include items with deadlines", () => {
			const items = [
				{
					id: uuidv4(),
					text: "Task with deadline",
					deadline: "2025-10-15T14:00:00.000Z",
					checked: false
				},
				{
					id: uuidv4(),
					text: "Task without deadline",
					deadline: null,
					checked: false
				},
				{
					id: uuidv4(),
					text: "Another task with deadline",
					deadline: "2025-10-16T10:00:00.000Z",
					checked: false
				}
			];

			const eventsToCreate = items.filter((item) => item.deadline && !item.checked);

			expect(eventsToCreate).toHaveLength(2);
			expect(eventsToCreate[0].deadline).not.toBeNull();
			expect(eventsToCreate[1].deadline).not.toBeNull();
		});

		test("should exclude checked items from calendar", () => {
			const items = [
				{
					id: uuidv4(),
					text: "Unchecked task",
					deadline: "2025-10-15T14:00:00.000Z",
					checked: false
				},
				{
					id: uuidv4(),
					text: "Completed task",
					deadline: "2025-10-16T10:00:00.000Z",
					checked: true
				}
			];

			const eventsToCreate = items.filter((item) => item.deadline && !item.checked);

			expect(eventsToCreate).toHaveLength(1);
			expect(eventsToCreate[0].text).toBe("Unchecked task");
		});

		test("should handle empty items array", () => {
			const items = [];
			const eventsToCreate = items.filter((item) => item.deadline && !item.checked);

			expect(eventsToCreate).toHaveLength(0);
		});
	});

	describe("Multi-Queue Support", () => {
		test("should collect events from multiple queues", () => {
			const data = {
				queues: [
					{
						id: "work",
						name: "Work Tasks",
						items: [
							{
								id: uuidv4(),
								text: "Work task 1",
								deadline: "2025-10-15T14:00:00.000Z",
								checked: false
							}
						]
					},
					{
						id: "home",
						name: "Home Tasks",
						items: [
							{
								id: uuidv4(),
								text: "Home task 1",
								deadline: "2025-10-16T10:00:00.000Z",
								checked: false
							}
						]
					}
				]
			};

			const events = [];
			data.queues.forEach((queue) => {
				queue.items.forEach((item) => {
					if (item.deadline && !item.checked) {
						events.push({
							queue: queue.name,
							item: item
						});
					}
				});
			});

			expect(events).toHaveLength(2);
			expect(events[0].queue).toBe("Work Tasks");
			expect(events[1].queue).toBe("Home Tasks");
		});

		test("should tag events with queue name", () => {
			const queueName = "Work Tasks";
			const item = {
				id: uuidv4(),
				text: "Important meeting",
				deadline: "2025-10-15T14:00:00.000Z",
				checked: false
			};

			const deadline = new Date(item.deadline);
			const icsEvent = {
				uid: item.id,
				title: item.text,
				start: [
					deadline.getFullYear(),
					deadline.getMonth() + 1,
					deadline.getDate(),
					deadline.getHours(),
					deadline.getMinutes()
				],
				startInputType: "local",
				startOutputType: "local",
				categories: [queueName, "TODO"],
				status: "CONFIRMED",
				busyStatus: "FREE",
				description: `Todo from ${queueName}`
			};

			expect(icsEvent.categories).toContain(queueName);
			expect(icsEvent.description).toBe("Todo from Work Tasks");
		});
	});

	describe("Empty Calendar", () => {
		test("should create valid empty ICS calendar", () => {
			const emptyICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//MMM-SimpleTodo//EN
CALSCALE:GREGORIAN
METHOD:PUBLISH
X-WR-CALNAME:Todos
X-WR-TIMEZONE:UTC
END:VCALENDAR`;

			expect(emptyICS).toContain("BEGIN:VCALENDAR");
			expect(emptyICS).toContain("END:VCALENDAR");
			expect(emptyICS).toContain("VERSION:2.0");
			expect(emptyICS).toContain("PRODID:-//MMM-SimpleTodo//EN");

			// Should not contain any events
			expect(emptyICS).not.toContain("BEGIN:VEVENT");
		});
	});

	describe("Date Conversion", () => {
		test("should correctly convert ISO date to ICS format", () => {
			const isoDate = "2025-10-15T14:30:00.000Z";
			const deadline = new Date(isoDate);

			const icsDate = [
				deadline.getFullYear(),
				deadline.getMonth() + 1,
				deadline.getDate(),
				deadline.getHours(),
				deadline.getMinutes()
			];

			expect(icsDate).toHaveLength(5);
			expect(icsDate[0]).toBe(2025); // year
			expect(icsDate[1]).toBe(10); // month (1-indexed)
			expect(icsDate[2]).toBe(15); // day
			expect(icsDate[3]).toBeGreaterThanOrEqual(0); // hour
			expect(icsDate[4]).toBeGreaterThanOrEqual(0); // minute
		});

		test("should handle different timezones", () => {
			const deadline1 = new Date("2025-10-15T14:30:00.000Z");
			const deadline2 = new Date("2025-10-15T14:30:00-05:00");

			const icsDate1 = [
				deadline1.getFullYear(),
				deadline1.getMonth() + 1,
				deadline1.getDate(),
				deadline1.getHours(),
				deadline1.getMinutes()
			];

			const icsDate2 = [
				deadline2.getFullYear(),
				deadline2.getMonth() + 1,
				deadline2.getDate(),
				deadline2.getHours(),
				deadline2.getMinutes()
			];

			// Dates should be different due to timezone
			expect(icsDate1).not.toEqual(icsDate2);
		});
	});
});
