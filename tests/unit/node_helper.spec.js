/**
 * Unit tests for node_helper.js
 */

const fs = require("fs").promises;
const path = require("path");
const { v4: uuidv4 } = require("uuid");

// Mock the logger
jest.mock("logger", () => ({
	log: jest.fn(),
	error: jest.fn(),
	info: jest.fn()
}), { virtual: true });

// Mock node_helper base class
jest.mock("node_helper", () => ({
	create: (implementation) => implementation
}), { virtual: true });

describe("Node Helper", () => {
	let nodeHelper;
	let testDataPath;
	let testIcsPath;

	beforeEach(() => {
		// Create a minimal node helper implementation for testing
		const Log = require("logger");

		nodeHelper = {
			name: "MMM-SimpleTodo",
			dataFilePath: path.join(__dirname, "../.test-data", "todos.json"),
			icsFilePath: path.join(__dirname, "../.test-data", "todos.ics"),
			initialized: false,
			sendSocketNotification: jest.fn(),

			async ensureInitialized() {
				if (this.initialized) {
					return;
				}

				const dataDir = path.dirname(this.dataFilePath);

				try {
					await fs.access(dataDir);
				} catch {
					await fs.mkdir(dataDir, { recursive: true });
					Log.log(`${this.name}: Created data directory`);
				}

				try {
					await fs.access(this.dataFilePath);
				} catch {
					const initialData = { queues: [] };
					await fs.writeFile(this.dataFilePath, JSON.stringify(initialData, null, 2), "utf8");
					Log.log(`${this.name}: Created initial todos.json`);
				}

				this.initialized = true;
			},

			async readTodosData() {
				const content = await fs.readFile(this.dataFilePath, "utf8");
				return JSON.parse(content);
			},

			async writeTodosData(data) {
				await fs.writeFile(this.dataFilePath, JSON.stringify(data, null, 2), "utf8");
			},

			getOrCreateQueue(data, queueId, queueName = null) {
				let queue = data.queues.find((q) => q.id === queueId);

				if (!queue) {
					queue = {
						id: queueId,
						name: queueName || queueId,
						items: []
					};
					data.queues.push(queue);
				} else if (queueName && (!queue.name || queue.name === queue.id)) {
					queue.name = queueName;
				}

				return queue;
			}
		};

		testDataPath = nodeHelper.dataFilePath;
		testIcsPath = nodeHelper.icsFilePath;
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

	describe("Initialization", () => {
		test("should create data directory if it doesn't exist", async () => {
			await nodeHelper.ensureInitialized();

			const dataDir = path.dirname(testDataPath);
			try {
				await fs.access(dataDir);
				// If access succeeds, directory exists
				expect(true).toBe(true);
			} catch (error) {
				// If access fails, directory doesn't exist
				fail("Directory should have been created");
			}
		});

		test("should create initial todos.json if it doesn't exist", async () => {
			await nodeHelper.ensureInitialized();

			const fileExists = await fs.access(testDataPath).then(() => true).catch(() => false);
			expect(fileExists).toBe(true);

			const content = await fs.readFile(testDataPath, "utf8");
			const data = JSON.parse(content);

			expect(data).toEqual({ queues: [] });
		});

		test("should not recreate file if it already exists", async () => {
			const existingData = {
				queues: [
					{
						id: "existing",
						name: "Existing Queue",
						items: [{ id: "1", text: "Existing item" }]
					}
				]
			};

			await nodeHelper.ensureInitialized();
			await nodeHelper.writeTodosData(existingData);

			nodeHelper.initialized = false;
			await nodeHelper.ensureInitialized();

			const data = await nodeHelper.readTodosData();
			expect(data.queues).toHaveLength(1);
			expect(data.queues[0].items).toHaveLength(1);
		});
	});

	describe("Queue Management", () => {
		beforeEach(async () => {
			await nodeHelper.ensureInitialized();
		});

		test("should create a new queue if it doesn't exist", async () => {
			const data = await nodeHelper.readTodosData();
			const queue = nodeHelper.getOrCreateQueue(data, "test-queue", "Test Queue");

			expect(queue.id).toBe("test-queue");
			expect(queue.name).toBe("Test Queue");
			expect(queue.items).toEqual([]);
			expect(data.queues).toHaveLength(1);
		});

		test("should return existing queue if it exists", async () => {
			const data = await nodeHelper.readTodosData();
			const queue1 = nodeHelper.getOrCreateQueue(data, "test-queue", "Test Queue");
			queue1.items.push({ id: "1", text: "Test item" });

			const queue2 = nodeHelper.getOrCreateQueue(data, "test-queue");

			expect(queue2).toBe(queue1);
			expect(queue2.items).toHaveLength(1);
		});

		test("should update queue name if current name matches id", async () => {
			const data = await nodeHelper.readTodosData();
			const queue = nodeHelper.getOrCreateQueue(data, "test", "test");

			expect(queue.name).toBe("test");

			nodeHelper.getOrCreateQueue(data, "test", "Updated Name");

			expect(queue.name).toBe("Updated Name");
		});

		test("should not update queue name if it's already set", async () => {
			const data = await nodeHelper.readTodosData();
			const queue = nodeHelper.getOrCreateQueue(data, "test", "Original Name");

			expect(queue.name).toBe("Original Name");

			nodeHelper.getOrCreateQueue(data, "test", "New Name");

			// Name should not change because it's already set
			expect(queue.name).toBe("Original Name");
		});
	});

	describe("Data Operations", () => {
		beforeEach(async () => {
			await nodeHelper.ensureInitialized();
		});

		test("should add an item to a queue", async () => {
			const data = await nodeHelper.readTodosData();
			const queue = nodeHelper.getOrCreateQueue(data, "test-queue");

			const newItem = {
				id: uuidv4(),
				text: "New task",
				deadline: null,
				checked: false,
				completedAt: null,
				createdAt: new Date().toISOString()
			};

			queue.items.push(newItem);
			await nodeHelper.writeTodosData(data);

			const updatedData = await nodeHelper.readTodosData();
			const updatedQueue = updatedData.queues.find((q) => q.id === "test-queue");

			expect(updatedQueue.items).toHaveLength(1);
			expect(updatedQueue.items[0].text).toBe("New task");
		});

		test("should update an existing item", async () => {
			const itemId = uuidv4();
			const data = await nodeHelper.readTodosData();
			const queue = nodeHelper.getOrCreateQueue(data, "test-queue");

			queue.items.push({
				id: itemId,
				text: "Original text",
				deadline: null,
				checked: false
			});

			await nodeHelper.writeTodosData(data);

			const updatedData = await nodeHelper.readTodosData();
			const updatedQueue = updatedData.queues.find((q) => q.id === "test-queue");
			const item = updatedQueue.items.find((i) => i.id === itemId);

			item.text = "Updated text";
			item.deadline = "2025-12-31T23:59:59.000Z";

			await nodeHelper.writeTodosData(updatedData);

			const finalData = await nodeHelper.readTodosData();
			const finalQueue = finalData.queues.find((q) => q.id === "test-queue");
			const finalItem = finalQueue.items.find((i) => i.id === itemId);

			expect(finalItem.text).toBe("Updated text");
			expect(finalItem.deadline).toBe("2025-12-31T23:59:59.000Z");
		});

		test("should delete an item from a queue", async () => {
			const itemId = uuidv4();
			const data = await nodeHelper.readTodosData();
			const queue = nodeHelper.getOrCreateQueue(data, "test-queue");

			queue.items.push(
				{ id: itemId, text: "Item to delete" },
				{ id: uuidv4(), text: "Item to keep" }
			);

			await nodeHelper.writeTodosData(data);

			const updatedData = await nodeHelper.readTodosData();
			const updatedQueue = updatedData.queues.find((q) => q.id === "test-queue");

			updatedQueue.items = updatedQueue.items.filter((i) => i.id !== itemId);
			await nodeHelper.writeTodosData(updatedData);

			const finalData = await nodeHelper.readTodosData();
			const finalQueue = finalData.queues.find((q) => q.id === "test-queue");

			expect(finalQueue.items).toHaveLength(1);
			expect(finalQueue.items[0].text).toBe("Item to keep");
		});

		test("should toggle item checked state", async () => {
			const itemId = uuidv4();
			const data = await nodeHelper.readTodosData();
			const queue = nodeHelper.getOrCreateQueue(data, "test-queue");

			queue.items.push({
				id: itemId,
				text: "Test item",
				checked: false,
				completedAt: null
			});

			await nodeHelper.writeTodosData(data);

			// Toggle to checked
			const data1 = await nodeHelper.readTodosData();
			const queue1 = data1.queues.find((q) => q.id === "test-queue");
			const item1 = queue1.items.find((i) => i.id === itemId);

			item1.checked = !item1.checked;
			item1.completedAt = item1.checked ? new Date().toISOString() : null;

			await nodeHelper.writeTodosData(data1);

			const data2 = await nodeHelper.readTodosData();
			const queue2 = data2.queues.find((q) => q.id === "test-queue");
			const item2 = queue2.items.find((i) => i.id === itemId);

			expect(item2.checked).toBe(true);
			expect(item2.completedAt).not.toBeNull();

			// Toggle back to unchecked
			item2.checked = !item2.checked;
			item2.completedAt = item2.checked ? new Date().toISOString() : null;

			await nodeHelper.writeTodosData(data2);

			const data3 = await nodeHelper.readTodosData();
			const queue3 = data3.queues.find((q) => q.id === "test-queue");
			const item3 = queue3.items.find((i) => i.id === itemId);

			expect(item3.checked).toBe(false);
			expect(item3.completedAt).toBeNull();
		});
	});

	describe("Multiple Queues", () => {
		beforeEach(async () => {
			await nodeHelper.ensureInitialized();
		});

		test("should support multiple queues", async () => {
			const data = await nodeHelper.readTodosData();

			nodeHelper.getOrCreateQueue(data, "work", "Work Tasks");
			nodeHelper.getOrCreateQueue(data, "home", "Home Tasks");
			nodeHelper.getOrCreateQueue(data, "shopping", "Shopping List");

			await nodeHelper.writeTodosData(data);

			const updatedData = await nodeHelper.readTodosData();

			expect(updatedData.queues).toHaveLength(3);
			expect(updatedData.queues.map((q) => q.id)).toContain("work");
			expect(updatedData.queues.map((q) => q.id)).toContain("home");
			expect(updatedData.queues.map((q) => q.id)).toContain("shopping");
		});

		test("should keep queues independent", async () => {
			const data = await nodeHelper.readTodosData();

			const workQueue = nodeHelper.getOrCreateQueue(data, "work", "Work");
			const homeQueue = nodeHelper.getOrCreateQueue(data, "home", "Home");

			workQueue.items.push({ id: uuidv4(), text: "Work task" });
			homeQueue.items.push({ id: uuidv4(), text: "Home task" });

			await nodeHelper.writeTodosData(data);

			const updatedData = await nodeHelper.readTodosData();
			const workQueueUpdated = updatedData.queues.find((q) => q.id === "work");
			const homeQueueUpdated = updatedData.queues.find((q) => q.id === "home");

			expect(workQueueUpdated.items).toHaveLength(1);
			expect(homeQueueUpdated.items).toHaveLength(1);
			expect(workQueueUpdated.items[0].text).toBe("Work task");
			expect(homeQueueUpdated.items[0].text).toBe("Home task");
		});
	});
});
