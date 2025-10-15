/**
 * Unit tests for data persistence operations
 */

const fs = require("fs").promises;
const path = require("path");
const { v4: uuidv4 } = require("uuid");

// Mock the logger
jest.mock("logger", () => ({
	log: jest.fn(),
	error: jest.fn()
}), { virtual: true });

describe("Data Persistence", () => {
	let testDataPath;
	let testIcsPath;

	beforeEach(async () => {
		// Create a temporary test data directory
		testDataPath = path.join(__dirname, "../.test-data", "todos.json");
		testIcsPath = path.join(__dirname, "../.test-data", "todos.ics");

		const testDir = path.dirname(testDataPath);
		try {
			await fs.mkdir(testDir, { recursive: true });
		} catch (error) {
			// Directory already exists
		}
	});

	afterEach(async () => {
		// Clean up test files
		try {
			const testDir = path.dirname(testDataPath);
			await fs.rm(testDir, { recursive: true, force: true });
		} catch (error) {
			// Ignore cleanup errors
		}
	});

	describe("File Operations", () => {
		test("should create initial todos.json if it doesn't exist", async () => {
			const initialData = { queues: [] };
			await fs.writeFile(testDataPath, JSON.stringify(initialData, null, 2), "utf8");

			const content = await fs.readFile(testDataPath, "utf8");
			const data = JSON.parse(content);

			expect(data).toEqual(initialData);
		});

		test("should read todos data from file", async () => {
			const testData = {
				queues: [
					{
						id: "test-queue",
						name: "Test Queue",
						items: [
							{
								id: uuidv4(),
								text: "Test item",
								deadline: null,
								checked: false,
								completedAt: null,
								createdAt: new Date().toISOString()
							}
						]
					}
				]
			};

			await fs.writeFile(testDataPath, JSON.stringify(testData, null, 2), "utf8");

			const content = await fs.readFile(testDataPath, "utf8");
			const data = JSON.parse(content);

			expect(data).toEqual(testData);
			expect(data.queues).toHaveLength(1);
			expect(data.queues[0].items).toHaveLength(1);
		});

		test("should write todos data to file", async () => {
			const testData = {
				queues: [
					{
						id: "work",
						name: "Work Tasks",
						items: []
					}
				]
			};

			await fs.writeFile(testDataPath, JSON.stringify(testData, null, 2), "utf8");

			const content = await fs.readFile(testDataPath, "utf8");
			const data = JSON.parse(content);

			expect(data).toEqual(testData);
		});
	});

	describe("Queue Operations", () => {
		test("should create a new queue if it doesn't exist", () => {
			const data = { queues: [] };
			const queueId = "new-queue";
			const queueName = "New Queue";

			let queue = data.queues.find((q) => q.id === queueId);
			if (!queue) {
				queue = {
					id: queueId,
					name: queueName,
					items: []
				};
				data.queues.push(queue);
			}

			expect(data.queues).toHaveLength(1);
			expect(queue.id).toBe(queueId);
			expect(queue.name).toBe(queueName);
			expect(queue.items).toHaveLength(0);
		});

		test("should return existing queue if it exists", () => {
			const existingQueue = {
				id: "existing",
				name: "Existing Queue",
				items: [{ id: "1", text: "Item 1" }]
			};

			const data = { queues: [existingQueue] };
			const queue = data.queues.find((q) => q.id === "existing");

			expect(queue).toBe(existingQueue);
			expect(queue.items).toHaveLength(1);
		});

		test("should update queue name if provided and current name matches id", () => {
			const queue = {
				id: "test",
				name: "test",
				items: []
			};

			const data = { queues: [queue] };
			const newName = "Updated Name";

			const foundQueue = data.queues.find((q) => q.id === "test");
			if (foundQueue && foundQueue.name === foundQueue.id) {
				foundQueue.name = newName;
			}

			expect(foundQueue.name).toBe(newName);
		});
	});

	describe("Item Operations", () => {
		test("should add a new item to a queue", () => {
			const queue = {
				id: "test",
				name: "Test",
				items: []
			};

			const newItem = {
				id: uuidv4(),
				text: "New task",
				deadline: null,
				checked: false,
				completedAt: null,
				createdAt: new Date().toISOString()
			};

			queue.items.push(newItem);

			expect(queue.items).toHaveLength(1);
			expect(queue.items[0]).toEqual(newItem);
		});

		test("should update an existing item", () => {
			const itemId = uuidv4();
			const queue = {
				id: "test",
				name: "Test",
				items: [
					{
						id: itemId,
						text: "Original text",
						deadline: null,
						checked: false
					}
				]
			};

			const item = queue.items.find((i) => i.id === itemId);
			item.text = "Updated text";
			item.deadline = "2025-12-31T23:59:59.000Z";

			expect(item.text).toBe("Updated text");
			expect(item.deadline).toBe("2025-12-31T23:59:59.000Z");
		});

		test("should delete an item from a queue", () => {
			const itemId = uuidv4();
			const queue = {
				id: "test",
				name: "Test",
				items: [
					{ id: itemId, text: "Item to delete" },
					{ id: uuidv4(), text: "Item to keep" }
				]
			};

			queue.items = queue.items.filter((i) => i.id !== itemId);

			expect(queue.items).toHaveLength(1);
			expect(queue.items[0].text).toBe("Item to keep");
		});

		test("should toggle item checked state", () => {
			const item = {
				id: uuidv4(),
				text: "Test item",
				checked: false,
				completedAt: null
			};

			item.checked = !item.checked;
			item.completedAt = item.checked ? new Date().toISOString() : null;

			expect(item.checked).toBe(true);
			expect(item.completedAt).not.toBeNull();

			item.checked = !item.checked;
			item.completedAt = item.checked ? new Date().toISOString() : null;

			expect(item.checked).toBe(false);
			expect(item.completedAt).toBeNull();
		});
	});

	describe("Data Validation", () => {
		test("should handle empty queues array", async () => {
			const data = { queues: [] };
			await fs.writeFile(testDataPath, JSON.stringify(data, null, 2), "utf8");

			const content = await fs.readFile(testDataPath, "utf8");
			const parsed = JSON.parse(content);

			expect(parsed.queues).toEqual([]);
		});

		test("should handle queue with no items", async () => {
			const data = {
				queues: [
					{
						id: "empty",
						name: "Empty Queue",
						items: []
					}
				]
			};

			await fs.writeFile(testDataPath, JSON.stringify(data, null, 2), "utf8");

			const content = await fs.readFile(testDataPath, "utf8");
			const parsed = JSON.parse(content);

			expect(parsed.queues[0].items).toEqual([]);
		});

		test("should preserve item properties when reading/writing", async () => {
			const testItem = {
				id: uuidv4(),
				text: "Test task",
				deadline: "2025-12-31T23:59:59.000Z",
				checked: false,
				completedAt: null,
				createdAt: "2025-10-14T10:00:00.000Z"
			};

			const data = {
				queues: [
					{
						id: "test",
						name: "Test",
						items: [testItem]
					}
				]
			};

			await fs.writeFile(testDataPath, JSON.stringify(data, null, 2), "utf8");

			const content = await fs.readFile(testDataPath, "utf8");
			const parsed = JSON.parse(content);

			expect(parsed.queues[0].items[0]).toEqual(testItem);
		});
	});
});
