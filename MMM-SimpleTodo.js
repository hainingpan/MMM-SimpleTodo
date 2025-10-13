/* global Module, Log */

/**
 * MMM-SimpleTodo
 * Interactive todo list manager for MagicMirror
 *
 * By MMM-SimpleTodo Contributors
 * MIT Licensed
 */

Module.register("MMM-SimpleTodo", {
	// Default module config
	defaults: {
		queueId: null, // Required: unique identifier for this queue
		queueName: "My Tasks", // Required: display name for this queue
		updateInterval: 60000, // Check for updates every minute
		showCompleted: true, // Show completed items before cleanup
		cleanupTime: "02:00", // Time to remove completed items (HH:MM format)
		maxItems: 50, // Maximum items to display
		animationSpeed: 300, // Animation speed for updates
		showDeadlines: true, // Show deadline dates for items
		allowEdit: true, // Allow editing items
		allowRename: true, // Allow renaming the list title
		dateFormat: "MMM D, YYYY" // Moment.js format for deadlines
	},

	// Required version of MagicMirror
	requiresVersion: "2.1.0",

	// Data storage
	queueData: null,
	editingItemId: null,
	lastCleanupCheck: null,

	/**
	 * Start the module
	 */
	start () {
		Log.info(`Starting module: ${this.name}`);

		// Validate required config
		if (!this.config.queueId) {
			Log.error(`${this.name}: queueId is required in config`);
			return;
		}

		// Initialize data
		this.queueData = { items: [], name: this.config.queueName };
		this.lastCleanupCheck = this.getLastCleanupTime();

		// Request initial data from node helper
		this.sendSocketNotification("GET_TODOS", {
			queueId: this.config.queueId,
			queueName: this.config.queueName
		});

		// Schedule periodic updates
		setInterval(() => {
			this.sendSocketNotification("GET_TODOS", {
				queueId: this.config.queueId,
				queueName: this.config.queueName
			});
		}, this.config.updateInterval);
	},

	/**
	 * Define required styles
	 * @returns {string[]} List of CSS files
	 */
	getStyles () {
		return ["MMM-SimpleTodo.css", "font-awesome.css"];
	},

	/**
	 * Define required scripts
	 * @returns {string[]} List of script files
	 */
	getScripts () {
		return ["moment.js"];
	},

	/**
	 * Handle socket notifications from node helper
	 * @param {string} notification Notification identifier
	 * @param {object} payload Notification payload
	 */
	socketNotificationReceived (notification, payload) {
		if (payload.queueId !== this.config.queueId) {
			return;
		}

		switch (notification) {
		case "TODOS_DATA":
			this.queueData = payload.data || { items: [], name: this.config.queueName };
			this.updateDom(this.config.animationSpeed);
			break;

		case "TODOS_ERROR":
			Log.error(`${this.name}: ${payload.error}`);
			break;

		default:
			break;
		}
	},

	/**
	 * Generate the DOM content for the module
	 * @returns {HTMLElement} The module DOM
	 */
	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "simpletodo-wrapper";

		// Create header
		const header = document.createElement("div");
		header.className = "simpletodo-header";

		const addBtnInline = document.createElement("button");
		addBtnInline.className = "simpletodo-add-inline";
		addBtnInline.innerHTML = '<i class="fas fa-plus"></i>';
		addBtnInline.title = "Add task";
		addBtnInline.onclick = (e) => {
			e.stopPropagation();
			this.showAddForm();
		};
		header.appendChild(addBtnInline);

		const title = document.createElement("span");
		title.className = "simpletodo-title";
		title.textContent = (this.queueData && this.queueData.name) || this.config.queueName || this.config.queueId;
		header.appendChild(title);

		if (this.config.allowRename !== false) {
			const renameBtn = document.createElement("button");
			renameBtn.className = "simpletodo-rename-btn";
			renameBtn.innerHTML = '<i class="fas fa-pen"></i>';
			renameBtn.title = "Rename list";
			renameBtn.onclick = (e) => {
				e.stopPropagation();
				this.renameQueue();
			};
			header.appendChild(renameBtn);
		}

		wrapper.appendChild(header);

		// Create items list
		const itemsList = document.createElement("div");
		itemsList.className = "simpletodo-items";

		if (!this.queueData || !this.queueData.items || this.queueData.items.length === 0) {
			const emptyMsg = document.createElement("div");
			emptyMsg.className = "simpletodo-empty";
			emptyMsg.innerHTML = "No tasks yet";
			itemsList.appendChild(emptyMsg);
		} else {
			// Filter items based on cleanup time
			const filteredItems = this.filterItemsForDisplay(this.queueData.items);
			const displayItems = filteredItems.slice(0, this.config.maxItems);

			displayItems.forEach((item) => {
				const itemElement = this.createItemElement(item);
				itemsList.appendChild(itemElement);
			});
		}

		wrapper.appendChild(itemsList);

		return wrapper;
	},

	/**
	 * Create a DOM element for a todo item
	 * @param {object} item Todo item data
	 * @returns {HTMLElement} Item DOM element
	 */
	createItemElement (item) {
		const itemDiv = document.createElement("div");
		itemDiv.className = `simpletodo-item ${item.checked ? "checked" : ""}`;

		// Checkbox
		const checkbox = document.createElement("div");
		checkbox.className = "simpletodo-checkbox";
		checkbox.innerHTML = item.checked ? '<i class="fas fa-check-square"></i>' : '<i class="far fa-square"></i>';
		checkbox.onclick = (e) => {
			e.stopPropagation();
			this.toggleItem(item.id);
		};
		itemDiv.appendChild(checkbox);

		// Text content
		const content = document.createElement("div");
		content.className = "simpletodo-content";

		const text = document.createElement("div");
		text.className = "simpletodo-text";
		text.innerHTML = item.text;
		content.appendChild(text);

		const actions = document.createElement("div");
		actions.className = "simpletodo-actions";

		const controls = document.createElement("div");
		controls.className = "simpletodo-controls";

		if (this.config.allowEdit) {
			const editBtn = document.createElement("div");
			editBtn.className = "simpletodo-edit-btn";
			editBtn.innerHTML = '<i class="fas fa-edit"></i>';
			editBtn.onclick = (e) => {
				e.stopPropagation();
				this.showEditForm(item);
			};
			controls.appendChild(editBtn);
		}

		const deleteBtn = document.createElement("div");
		deleteBtn.className = "simpletodo-delete-btn";
		deleteBtn.innerHTML = '<i class="fas fa-trash"></i>';
		deleteBtn.onclick = (e) => {
			e.stopPropagation();
			this.deleteItem(item.id);
		};
		controls.appendChild(deleteBtn);

		actions.appendChild(controls);

		// Deadline footnote
		if (this.config.showDeadlines && item.deadline) {
			const deadline = document.createElement("div");
			deadline.className = "simpletodo-deadline";
			const deadlineDate = moment(item.deadline);
			const isOverdue = deadlineDate.isBefore(moment()) && !item.checked;

			deadline.innerHTML = deadlineDate.format("MM/DD");
			if (isOverdue) {
				deadline.classList.add("overdue");
			}
			actions.appendChild(deadline);
		}

		itemDiv.appendChild(content);
		itemDiv.appendChild(actions);

		return itemDiv;
	},

	/**
	 * Filter items based on cleanup time (hide old completed items)
	 * @param {object[]} items Array of todo items
	 * @returns {object[]} Filtered items
	 */
	filterItemsForDisplay (items) {
		if (!this.config.showCompleted) {
			return items.filter((item) => !item.checked);
		}

		const cleanupTime = this.getLastCleanupTime();

		return items.filter((item) => {
			if (!item.checked) {
				return true;
			}
			// Show completed items if they were completed after last cleanup
			if (item.completedAt) {
				return moment(item.completedAt).isAfter(cleanupTime);
			}
			return true;
		});
	},

	/**
	 * Get the most recent cleanup time (today or yesterday at configured time)
	 * @returns {moment.Moment} Cleanup time
	 */
	getLastCleanupTime () {
		const [hours, minutes] = this.config.cleanupTime.split(":");
		let cleanupTime = moment().hours(parseInt(hours)).minutes(parseInt(minutes)).seconds(0).milliseconds(0);

		// If we haven't passed cleanup time today, use yesterday's cleanup time
		if (moment().isBefore(cleanupTime)) {
			cleanupTime = cleanupTime.subtract(1, "day");
		}

		return cleanupTime;
	},

	/**
	 * Toggle item checked state
	 * @param {string} itemId Item ID
	 */
	toggleItem (itemId) {
		this.sendSocketNotification("TOGGLE_ITEM", {
			queueId: this.config.queueId,
			itemId: itemId
		});
	},

	/**
	 * Delete an item
	 * @param {string} itemId Item ID
	 */
	deleteItem (itemId) {
		if (confirm("Delete this task?")) {
			this.sendSocketNotification("DELETE_ITEM", {
				queueId: this.config.queueId,
				itemId: itemId
			});
		}
	},

	/**
	 * Rename the current queue/title
	 */
	renameQueue () {
		const currentName = (this.queueData && this.queueData.name) || this.config.queueName || "";
		const newName = prompt("Rename list:", currentName);
		if (!newName || newName.trim() === "" || newName.trim() === currentName) {
			return;
		}

		this.sendSocketNotification("RENAME_QUEUE", {
			queueId: this.config.queueId,
			name: newName.trim()
		});
	},

	/**
	 * Show add form dialog
	 */
	showAddForm () {
		const text = prompt("Enter task description:");
		if (!text || text.trim() === "") {
			return;
		}

		const addDeadline = confirm("Add a deadline to this task?");
		let deadline = null;

		if (addDeadline) {
			const deadlineInput = prompt("Enter deadline (YYYY-MM-DD HH:MM, YYYY/MM/DD HH:MM, MM/DD HH:MM, MM/DD, YYYY-MM-DD, YYYY/MM/DD, or HH:MM):");
			if (deadlineInput) {
				deadline = this.parseDeadline(deadlineInput);
			}
		}

		this.sendSocketNotification("ADD_ITEM", {
			queueId: this.config.queueId,
			text: text.trim(),
			deadline: deadline
		});
	},

	/**
	 * Show edit form dialog
	 * @param {object} item Item to edit
	 */
	showEditForm (item) {
		const newText = prompt("Edit task description:", item.text);
		if (!newText || newText.trim() === "") {
			return;
		}

		const updateDeadline = confirm("Update deadline?");
		let deadline = item.deadline;

		if (updateDeadline) {
			const deadlineInput = prompt(
				"Enter deadline (YYYY-MM-DD HH:MM, YYYY/MM/DD HH:MM, MM/DD HH:MM, MM/DD, YYYY-MM-DD, YYYY/MM/DD, or HH:MM), leave empty to remove:",
				item.deadline ? moment(item.deadline).format("YYYY-MM-DD HH:mm") : ""
			);

			if (deadlineInput === "") {
				deadline = null;
			} else if (deadlineInput) {
				deadline = this.parseDeadline(deadlineInput);
			}
		}

		this.sendSocketNotification("UPDATE_ITEM", {
			queueId: this.config.queueId,
			itemId: item.id,
			text: newText.trim(),
			deadline: deadline
		});
	},

	/**
	 * Parse deadline string to ISO format
	 * @param {string} input Deadline input string
	 * @returns {string|null} ISO date string or null
	 */
	parseDeadline (input) {
		const trimmed = input.trim();
		if (!trimmed) {
			return null;
		}

		const now = moment();

		// Base patterns (hyphen) expanded to allow slash separators
		const basePatterns = [
			"YYYY-MM-DD HH:mm",
			"YYYY-MM-DD hh:mm A",
			"YYYY-MM-DD",
			"MM-DD HH:mm",
			"MM-DD hh:mm A",
			"MM-DD"
		];

		const patterns = [];
		basePatterns.forEach((pattern) => {
			patterns.push(pattern);
			if (pattern.includes("-")) {
				patterns.push(pattern.replace(/-/g, "/"));
			}
		});

		for (const pattern of patterns) {
			const parsed = moment(trimmed, pattern, true);
			if (parsed.isValid()) {
				const includesYear = pattern.includes("YYYY");
				if (!includesYear) {
					parsed.year(now.year());
					if (parsed.isBefore(now)) {
						parsed.add(1, "year");
					}
				}

				const hasTime = pattern.includes("HH") || pattern.includes("hh");
				if (!hasTime) {
					return parsed.endOf("day").toISOString();
				}

				return parsed.toISOString();
			}
		}

		// Time only formats use today's date (or tomorrow if time already passed)
		const timeOnly = moment(trimmed, ["HH:mm", "hh:mm A"], true);
		if (timeOnly.isValid()) {
			timeOnly.year(now.year()).month(now.month()).date(now.date());
			if (timeOnly.isBefore(now)) {
				timeOnly.add(1, "day");
			}
			return timeOnly.toISOString();
		}

		return null;
	}
});
