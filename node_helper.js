/**
 * Node Helper for MMM-SimpleTodo
 * Handles file operations and ICS generation
 *
 * By MMM-SimpleTodo Contributors
 * MIT Licensed
 */

const NodeHelper = require("node_helper");
const Log = require("logger");
const fs = require("fs").promises;
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const ics = require("ics");

module.exports = NodeHelper.create({
	/**
	 * Start the node helper
	 */
	start () {
		Log.log(`Starting node helper for: ${this.name}`);
		this.dataFilePath = path.join(__dirname, "data", "todos.json");
		this.icsFilePath = path.join(__dirname, "data", "todos.ics");
		this.initialized = false;
	},

	/**
	 * Set up Express app to serve the ICS file
	 * @param {object} app Express app
	 */
	setExpressApp (app) {
		const self = this;

		// Serve the ICS file at /MMM-SimpleTodo/data/todos.ics
		app.get("/MMM-SimpleTodo/data/todos.ics", async (req, res) => {
			try {
				const icsContent = await fs.readFile(self.icsFilePath, "utf8");
				res.setHeader("Content-Type", "text/calendar; charset=utf-8");
				res.setHeader("Content-Disposition", "inline; filename=todos.ics");
				res.send(icsContent);
				Log.log(`${self.name}: Served ICS file`);
			} catch (error) {
				Log.error(`${self.name}: Error serving ICS file:`, error);
				res.status(404).send("ICS file not found");
			}
		});

		Log.log(`${this.name}: Express route registered for ICS file`);
	},

	/**
	 * Handle socket notifications from frontend
	 * @param {string} notification Notification identifier
	 * @param {object} payload Notification payload
	 */
	async socketNotificationReceived (notification, payload) {
		try {
			await this.ensureInitialized();

			switch (notification) {
			case "GET_TODOS":
				await this.handleGetTodos(payload);
				break;

			case "ADD_ITEM":
				await this.handleAddItem(payload);
				break;

			case "UPDATE_ITEM":
				await this.handleUpdateItem(payload);
				break;

			case "DELETE_ITEM":
				await this.handleDeleteItem(payload);
				break;

			case "TOGGLE_ITEM":
				await this.handleToggleItem(payload);
				break;

			case "RENAME_QUEUE":
				await this.handleRenameQueue(payload);
				break;

			default:
				break;
			}
		} catch (error) {
			Log.error(`${this.name} error:`, error);
			this.sendSocketNotification("TODOS_ERROR", {
				queueId: payload.queueId,
				error: error.message
			});
		}
	},

	/**
	 * Ensure data directory and file exist
	 */
	async ensureInitialized () {
		if (this.initialized) {
			return;
		}

		const dataDir = path.dirname(this.dataFilePath);

		try {
			await fs.access(dataDir);
		} catch {
			// Directory doesn't exist, create it
			await fs.mkdir(dataDir, { recursive: true });
			Log.log(`${this.name}: Created data directory`);
		}

		try {
			await fs.access(this.dataFilePath);
		} catch {
			// File doesn't exist, create empty structure
			const initialData = { queues: [] };
			await fs.writeFile(this.dataFilePath, JSON.stringify(initialData, null, 2), "utf8");
			Log.log(`${this.name}: Created initial todos.json`);
		}

		this.initialized = true;
	},

	/**
	 * Read all todos data from file
	 * @returns {Promise<object>} Todos data
	 */
	async readTodosData () {
		const content = await fs.readFile(this.dataFilePath, "utf8");
		return JSON.parse(content);
	},

	/**
	 * Write todos data to file
	 * @param {object} data Todos data
	 */
	async writeTodosData (data) {
		await fs.writeFile(this.dataFilePath, JSON.stringify(data, null, 2), "utf8");
	},

	/**
	 * Get or create a queue
	 * @param {object} data All todos data
	 * @param {string} queueId Queue identifier
	 * @returns {object} Queue object
	 */
	getOrCreateQueue (data, queueId, queueName = null) {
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
	},

	/**
	 * Handle GET_TODOS request
	 * @param {object} payload Request payload
	 */
	async handleGetTodos (payload) {
		const data = await this.readTodosData();
		const queue = this.getOrCreateQueue(data, payload.queueId, payload.queueName);

		this.sendSocketNotification("TODOS_DATA", {
			queueId: payload.queueId,
			data: queue
		});
	},

	/**
	 * Handle ADD_ITEM request
	 * @param {object} payload Request payload
	 */
	async handleAddItem (payload) {
		const data = await this.readTodosData();
		const queue = this.getOrCreateQueue(data, payload.queueId);

		const newItem = {
			id: uuidv4(),
			text: payload.text,
			deadline: payload.deadline || null,
			checked: false,
			completedAt: null,
			createdAt: new Date().toISOString()
		};

		queue.items.push(newItem);
		await this.writeTodosData(data);
		await this.regenerateICS(data);

		this.sendSocketNotification("TODOS_DATA", {
			queueId: payload.queueId,
			data: queue
		});
	},

	/**
	 * Handle UPDATE_ITEM request
	 * @param {object} payload Request payload
	 */
	async handleUpdateItem (payload) {
		const data = await this.readTodosData();
		const queue = this.getOrCreateQueue(data, payload.queueId);

		const item = queue.items.find((i) => i.id === payload.itemId);
		if (item) {
			if (payload.text !== undefined) {
				item.text = payload.text;
			}
			if (payload.deadline !== undefined) {
				item.deadline = payload.deadline;
			}

			await this.writeTodosData(data);
			await this.regenerateICS(data);
		}

		this.sendSocketNotification("TODOS_DATA", {
			queueId: payload.queueId,
			data: queue
		});
	},

	/**
	 * Handle DELETE_ITEM request
	 * @param {object} payload Request payload
	 */
	async handleDeleteItem (payload) {
		const data = await this.readTodosData();
		const queue = this.getOrCreateQueue(data, payload.queueId);

		queue.items = queue.items.filter((i) => i.id !== payload.itemId);
		await this.writeTodosData(data);
		await this.regenerateICS(data);

		this.sendSocketNotification("TODOS_DATA", {
			queueId: payload.queueId,
			data: queue
		});
	},

	/**
	 * Handle TOGGLE_ITEM request
	 * @param {object} payload Request payload
	 */
	async handleToggleItem (payload) {
		const data = await this.readTodosData();
		const queue = this.getOrCreateQueue(data, payload.queueId);

		const item = queue.items.find((i) => i.id === payload.itemId);
		if (item) {
			item.checked = !item.checked;
			item.completedAt = item.checked ? new Date().toISOString() : null;

			await this.writeTodosData(data);
		}

		this.sendSocketNotification("TODOS_DATA", {
			queueId: payload.queueId,
			data: queue
		});
	},

	/**
	 * Handle RENAME_QUEUE request
	 * @param {object} payload Request payload
	 */
	async handleRenameQueue (payload) {
		const data = await this.readTodosData();
		const queue = this.getOrCreateQueue(data, payload.queueId);
		const newName = (payload.name || "").trim();

		if (newName && queue.name !== newName) {
			queue.name = newName;
			await this.writeTodosData(data);
			await this.regenerateICS(data);
		}

		this.sendSocketNotification("TODOS_DATA", {
			queueId: payload.queueId,
			data: queue
		});
	},

	/**
	 * Regenerate ICS calendar file with all items that have deadlines
	 * @param {object} data All todos data
	 */
	async regenerateICS (data) {
		const events = [];

		// Collect all items with deadlines from all queues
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

		if (events.length === 0) {
			// Create empty calendar if no events
			try {
				await fs.writeFile(this.icsFilePath, this.createEmptyICS(), "utf8");
			} catch (error) {
				Log.error(`${this.name}: Error writing empty ICS file:`, error);
			}
			return;
		}

		// Convert items to ICS events
		const icsEvents = events.map((evt) => {
			const deadline = new Date(evt.item.deadline);

			return {
				uid: evt.item.id,
				title: evt.item.text,
				start: [
					deadline.getFullYear(),
					deadline.getMonth() + 1,
					deadline.getDate(),
					deadline.getHours(),
					deadline.getMinutes()
				],
				startInputType: "local",
				startOutputType: "local",
				categories: [evt.queue, "TODO"],
				status: "CONFIRMED",
				busyStatus: "FREE",
				description: `Todo from ${evt.queue}`
			};
		});

		// Generate ICS content
		ics.createEvents(icsEvents, async (error, value) => {
			if (error) {
				Log.error(`${this.name}: Error generating ICS:`, error);
				return;
			}

			try {
				await fs.writeFile(this.icsFilePath, value, "utf8");
				Log.log(`${this.name}: Generated ICS file with ${events.length} events`);
			} catch (writeError) {
				Log.error(`${this.name}: Error writing ICS file:`, writeError);
			}
		});
	},

	/**
	 * Create an empty ICS calendar file
	 * @returns {string} Empty ICS content
	 */
	createEmptyICS () {
		return `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//MMM-SimpleTodo//EN
CALSCALE:GREGORIAN
METHOD:PUBLISH
X-WR-CALNAME:Todos
X-WR-TIMEZONE:UTC
END:VCALENDAR`;
	}
});
