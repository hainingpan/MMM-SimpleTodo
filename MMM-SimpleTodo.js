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
		console.log("=== MMM-SimpleTodo START ===", this.config.queueId);
		Log.info(`Starting module: ${this.name}`);

		// Validate required config
		if (!this.config.queueId) {
			Log.error(`${this.name}: queueId is required in config`);
			return;
		}

		// Initialize data
		this.queueData = { items: [], name: this.config.queueName };
		this.lastCleanupCheck = this.getLastCleanupTime();
		this.addFormOpen = false;
		this.addFormDraft = { text: "", deadline: "" };
		this.editingItemId = null;
		this.editDraft = { text: "", deadline: "" };
		this.renameFormOpen = false;
		this.renameDraft = this.config.queueName || "";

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
			const oldData = this.queueData;
			this.queueData = payload.data || { items: [], name: this.config.queueName };
			if (!this.renameFormOpen) {
				this.renameDraft = (this.queueData && this.queueData.name) || this.config.queueName || this.config.queueId;
			}

			// Skip DOM update if user is actively editing
			if (this.editingItemId || this.addFormOpen || this.renameFormOpen) {
				console.log(`[${this.config.queueId}] Skipping update - user is editing (editingItemId: ${this.editingItemId}, addFormOpen: ${this.addFormOpen}, renameFormOpen: ${this.renameFormOpen})`);
				return;
			}

			// Also skip if any input field in our module has focus
			if (this.hasActiveInput()) {
				console.log(`[${this.config.queueId}] Skipping update - input has focus`);
				return;
			}

			// Check if data actually changed - if not, skip DOM update entirely
			if (this.dataEquals(oldData, this.queueData)) {
				console.log(`[${this.config.queueId}] Data unchanged, skipping DOM update`);
				// Data hasn't changed, no need to update DOM at all
				return;
			}

			console.log(`[${this.config.queueId}] Data changed, updating DOM`);

			// Try to update silently if possible, otherwise do full update
			const silentSuccess = this.updateDomSilently(oldData, this.queueData);
			if (!silentSuccess) {
				console.log(`[${this.config.queueId}] Silent update failed, doing full updateDom()`);
				this.updateDom(this.config.animationSpeed);
			} else {
				console.log(`[${this.config.queueId}] Silent update succeeded`);
			}
			break;

		case "TODOS_ERROR":
			Log.error(`${this.name}: ${payload.error}`);
			break;

		default:
			break;
		}
	},

	/**
	 * Check if any input field in this module currently has focus
	 * @returns {boolean} True if an input has focus
	 */
	hasActiveInput () {
		const wrapper = this.getDomWrapper();
		if (!wrapper) {
			return false;
		}

		const activeElement = document.activeElement;
		if (!activeElement) {
			return false;
		}

		// Check if the active element is an input inside our wrapper
		return wrapper.contains(activeElement) &&
		       (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA');
	},

	/**
	 * Compare two data objects to see if they're equal
	 * @param {object} oldData Previous queue data
	 * @param {object} newData New queue data
	 * @returns {boolean} True if data is the same
	 */
	dataEquals (oldData, newData) {
		// If one is null/undefined and the other isn't, they're different
		if (!oldData && newData) return false;
		if (oldData && !newData) return false;
		if (!oldData && !newData) return true;

		// Compare names
		if (oldData.name !== newData.name) return false;

		const oldItems = oldData.items || [];
		const newItems = newData.items || [];

		// Compare item counts
		if (oldItems.length !== newItems.length) return false;

		// Compare each item
		for (let i = 0; i < oldItems.length; i++) {
			const oldItem = oldItems[i];
			const newItem = newItems[i];

			if (oldItem.id !== newItem.id) return false;
			if (oldItem.text !== newItem.text) return false;
			if (oldItem.checked !== newItem.checked) return false;
			if (oldItem.deadline !== newItem.deadline) return false;
			if (oldItem.completedAt !== newItem.completedAt) return false;
		}

		return true;
	},

	/**
	 * Update DOM silently without full re-render
	 * @param {object} oldData Previous queue data
	 * @param {object} newData New queue data
	 * @returns {boolean} True if silent update was successful, false if full update needed
	 */
	updateDomSilently (oldData, newData) {
		// If no old data, we need full update
		if (!oldData) {
			Log.debug(`${this.name} (${this.config.queueId}): No oldData, need full update`);
			return false;
		}

		const wrapper = this.getDomWrapper();
		if (!wrapper) {
			Log.debug(`${this.name} (${this.config.queueId}): No wrapper found for silent update`);
			return false;
		}

		// Update title if changed
		if (oldData.name !== newData.name) {
			const titleElement = wrapper.querySelector(".simpletodo-title");
			if (titleElement) {
				titleElement.textContent = newData.name || this.config.queueName || this.config.queueId;
			}
		}

		// Update items list
		const itemsList = wrapper.querySelector(".simpletodo-items");
		if (!itemsList) {
			Log.debug(`${this.name} (${this.config.queueId}): No items list found`);
			return false;
		}

		const oldItems = oldData.items || [];
		const newItems = newData.items || [];

		// Filter items for display
		const oldFiltered = this.filterItemsForDisplay(oldItems);
		const newFiltered = this.filterItemsForDisplay(newItems);

		// If structure changed significantly, do full update
		if (oldFiltered.length !== newFiltered.length) {
			Log.debug(`${this.name} (${this.config.queueId}): Item count changed (${oldFiltered.length} -> ${newFiltered.length}), need full update`);
			return false;
		}

		// If both lists are empty, nothing to update
		if (oldFiltered.length === 0 && newFiltered.length === 0) {
			Log.debug(`${this.name} (${this.config.queueId}): Both lists empty, silent update OK`);
			return true;
		}

		// Update each item in place
		for (let i = 0; i < newFiltered.length; i++) {
			const oldItem = oldFiltered[i];
			const newItem = newFiltered[i];

			// If item ID changed, structure is different - need full update
			if (oldItem.id !== newItem.id) {
				Log.debug(`${this.name} (${this.config.queueId}): Item ID changed at index ${i}, need full update`);
				return false;
			}

			// Find the DOM element for this item
			const itemElements = itemsList.querySelectorAll(".simpletodo-item");
			if (!itemElements[i]) {
				Log.debug(`${this.name} (${this.config.queueId}): DOM element missing at index ${i}, need full update`);
				return false;
			}

			const itemElement = itemElements[i];

			// Update checkbox if checked state changed
			if (oldItem.checked !== newItem.checked) {
				const checkbox = itemElement.querySelector(".simpletodo-checkbox");
				if (checkbox) {
					checkbox.innerHTML = newItem.checked ? '<i class="fas fa-check-square"></i>' : '<i class="far fa-square"></i>';
					if (newItem.checked) {
						itemElement.classList.add("checked");
					} else {
						itemElement.classList.remove("checked");
					}
				}
			}

			// Update text if changed
			if (oldItem.text !== newItem.text) {
				const textElement = itemElement.querySelector(".simpletodo-text");
				if (textElement) {
					textElement.innerHTML = newItem.text;
				}
			}

			// Update deadline if changed
			if (oldItem.deadline !== newItem.deadline) {
				const deadlineElement = itemElement.querySelector(".simpletodo-deadline");
				if (this.config.showDeadlines && newItem.deadline) {
					const deadlineDate = moment(newItem.deadline);
					const isOverdue = deadlineDate.isBefore(moment()) && !newItem.checked;

					if (deadlineElement) {
						deadlineElement.innerHTML = deadlineDate.format("MM/DD");
						if (isOverdue) {
							deadlineElement.classList.add("overdue");
						} else {
							deadlineElement.classList.remove("overdue");
						}
					} else {
						// Deadline was added, need full update to add element
						Log.debug(`${this.name} (${this.config.queueId}): Deadline added at index ${i}, need full update`);
						return false;
					}
				} else if (deadlineElement) {
					// Deadline was removed, need full update to remove element
					Log.debug(`${this.name} (${this.config.queueId}): Deadline removed at index ${i}, need full update`);
					return false;
				}
			}
		}

		// Silent update successful
		Log.debug(`${this.name} (${this.config.queueId}): Silent update successful`);
		return true;
	},

	/**
	 * Get the wrapper DOM element for this module
	 * @returns {HTMLElement|null} Wrapper element or null
	 */
	getDomWrapper () {
		// The module wrapper has id = this.identifier
		const moduleWrapper = document.getElementById(this.identifier);
		if (!moduleWrapper) {
			return null;
		}

		// Look for our content wrapper inside module.content div
		const contentDiv = moduleWrapper.querySelector(".module-content");
		if (!contentDiv) {
			return null;
		}

		return contentDiv.querySelector(".simpletodo-wrapper");
	},

	/**
	 * Generate the DOM content for the module
	 * @returns {HTMLElement} The module DOM
	 */
	getDom () {
		const timestamp = new Date().toLocaleTimeString();
		console.error(`!!! [${this.config.queueId}] getDom() called at ${timestamp} - FULL WIDGET REGENERATION !!!`);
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

		const titleText = (this.queueData && this.queueData.name) || this.config.queueName || this.config.queueId;
		const titleContainer = document.createElement("div");
		titleContainer.className = "simpletodo-title-container";

		if (this.renameFormOpen && this.config.allowRename !== false) {
			const renameInput = document.createElement("input");
			renameInput.type = "text";
			renameInput.className = "simpletodo-input simpletodo-rename-input";
			renameInput.value = this.renameDraft || titleText;
			renameInput.placeholder = "List name";
			renameInput.oninput = (e) => {
				this.renameDraft = e.target.value;
			};
			renameInput.onkeydown = (e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					this.submitRenameForm();
				} else if (e.key === "Escape") {
					e.preventDefault();
					this.cancelRenameForm();
				}
			};
			titleContainer.appendChild(renameInput);

			const renameActions = document.createElement("div");
			renameActions.className = "simpletodo-rename-actions";

			const cancelRename = document.createElement("button");
			cancelRename.className = "simpletodo-btn muted icon";
			cancelRename.innerHTML = '<i class="fas fa-times"></i>';
			cancelRename.title = "Cancel";
			cancelRename.onclick = (e) => {
				e.stopPropagation();
				this.cancelRenameForm();
			};

			const saveRename = document.createElement("button");
			saveRename.className = "simpletodo-btn primary icon";
			saveRename.innerHTML = '<i class="fas fa-check"></i>';
			saveRename.title = "Save";
			saveRename.onclick = (e) => {
				e.stopPropagation();
				this.submitRenameForm();
			};

			renameActions.appendChild(cancelRename);
			renameActions.appendChild(saveRename);
			titleContainer.appendChild(renameActions);
		} else {
			const title = document.createElement("span");
			title.className = "simpletodo-title";
			title.textContent = titleText;
			if (this.config.allowRename !== false) {
				title.classList.add("clickable");
				title.onclick = () => {
					this.showRenameForm(titleText);
				};
			}
			titleContainer.appendChild(title);

			if (this.config.allowRename !== false) {
				const renameBtn = document.createElement("button");
				renameBtn.className = "simpletodo-rename-btn";
				renameBtn.innerHTML = '<i class="fas fa-pen"></i>';
				renameBtn.title = "Rename list";
				renameBtn.onclick = (e) => {
					e.stopPropagation();
					this.showRenameForm(titleText);
				};
				titleContainer.appendChild(renameBtn);
			}
		}

		header.appendChild(titleContainer);

		wrapper.appendChild(header);

		if (this.addFormOpen) {
			wrapper.appendChild(this.createAddForm());
		}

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
	if (this.editingItemId === item.id) {
		return this.createEditItemElement(item);
	}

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

	createAddForm () {
		const form = document.createElement("div");
		form.className = "simpletodo-form";

		const textInput = document.createElement("input");
		textInput.type = "text";
		textInput.className = "simpletodo-input";
		textInput.placeholder = "Task description";
		textInput.value = this.addFormDraft.text || "";
		textInput.oninput = (e) => {
			this.addFormDraft.text = e.target.value;
		};
		form.appendChild(textInput);

		const deadlineInput = document.createElement("input");
		deadlineInput.type = "text";
		deadlineInput.className = "simpletodo-input";
		deadlineInput.placeholder = "Deadline (optional)";
		deadlineInput.value = this.addFormDraft.deadline || "";
		deadlineInput.oninput = (e) => {
			this.addFormDraft.deadline = e.target.value;
		};
		form.appendChild(deadlineInput);

		const actions = document.createElement("div");
		actions.className = "simpletodo-form-actions";

		const cancelBtn = document.createElement("button");
		cancelBtn.className = "simpletodo-btn muted icon";
		cancelBtn.innerHTML = '<i class="fas fa-times"></i>';
		cancelBtn.title = "Cancel";
		cancelBtn.onclick = (e) => {
			e.stopPropagation();
			this.cancelAddForm();
		};

		const saveBtn = document.createElement("button");
		saveBtn.className = "simpletodo-btn primary icon";
		saveBtn.innerHTML = '<i class="fas fa-check"></i>';
		saveBtn.title = "Add";
		saveBtn.onclick = (e) => {
			e.stopPropagation();
			this.submitAddForm();
		};

		actions.appendChild(cancelBtn);
		actions.appendChild(saveBtn);
		form.appendChild(actions);

		return form;
	},

	createEditItemElement (item) {
		const itemDiv = document.createElement("div");
		itemDiv.className = "simpletodo-item editing";

		const placeholder = document.createElement("div");
		placeholder.className = "simpletodo-checkbox placeholder";
		placeholder.innerHTML = item.checked ? '<i class="fas fa-check-square"></i>' : '<i class="far fa-square"></i>';
		itemDiv.appendChild(placeholder);

		const content = document.createElement("div");
		content.className = "simpletodo-edit-fields";

		const textInput = document.createElement("input");
		textInput.type = "text";
		textInput.className = "simpletodo-input";
		textInput.placeholder = "Task description";
		textInput.value = this.editDraft.text || "";
		textInput.oninput = (e) => {
			this.editDraft.text = e.target.value;
		};
		content.appendChild(textInput);

		const deadlineInput = document.createElement("input");
		deadlineInput.type = "text";
		deadlineInput.className = "simpletodo-input";
		deadlineInput.placeholder = "Deadline (optional)";
		deadlineInput.value = this.editDraft.deadline || "";
		deadlineInput.oninput = (e) => {
			this.editDraft.deadline = e.target.value;
		};
		content.appendChild(deadlineInput);

		itemDiv.appendChild(content);

		const actions = document.createElement("div");
		actions.className = "simpletodo-actions editing";

		const controls = document.createElement("div");
		controls.className = "simpletodo-controls";

		const cancelBtn = document.createElement("button");
		cancelBtn.className = "simpletodo-btn muted icon";
		cancelBtn.innerHTML = '<i class="fas fa-times"></i>';
		cancelBtn.title = "Cancel";
		cancelBtn.onclick = (e) => {
			e.stopPropagation();
			this.cancelEditForm();
		};

		const saveBtn = document.createElement("button");
		saveBtn.className = "simpletodo-btn primary icon";
		saveBtn.innerHTML = '<i class="fas fa-check"></i>';
		saveBtn.title = "Save";
		saveBtn.onclick = (e) => {
			e.stopPropagation();
			this.submitEditForm(item.id);
		};

		controls.appendChild(cancelBtn);
		controls.appendChild(saveBtn);
		actions.appendChild(controls);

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
		this.sendNotification("CALENDAR_FETCH");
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
			this.sendNotification("CALENDAR_FETCH");
		}
	},

	/**
	 * Show add form dialog
	 */
	showAddForm () {
		if (this.addFormOpen) {
			this.cancelAddForm();
		} else {
			this.addFormOpen = true;
			this.renameFormOpen = false;
			this.editingItemId = null;
			this.addFormDraft = this.addFormDraft || { text: "", deadline: "" };
			this.updateDom(0);
		}
	},

	cancelAddForm () {
		this.addFormOpen = false;
		this.addFormDraft = { text: "", deadline: "" };
		this.updateDom(0);
	},

	submitAddForm () {
		const text = (this.addFormDraft.text || "").trim();
		if (!text) {
			alert("Task description is required.");
			return;
		}

		let deadline = null;
		const rawDeadline = (this.addFormDraft.deadline || "").trim();
		if (rawDeadline) {
			const parsed = this.parseDeadline(rawDeadline);
			if (!parsed) {
				alert("Deadline format not recognized. Try YYYY/MM/DD HH:MM, MM/DD HH:MM, MM/DD, or HH:MM.");
				return;
			}
			deadline = parsed;
		}

		this.sendSocketNotification("ADD_ITEM", {
			queueId: this.config.queueId,
			text: text,
			deadline: deadline
		});
		this.sendNotification("CALENDAR_FETCH");

		this.addFormOpen = false;
		this.addFormDraft = { text: "", deadline: "" };
		this.updateDom(0);
	},

	/**
	 * Show edit form inline
	 * @param {object} item Item to edit
	 */
	showEditForm (item) {
		this.addFormOpen = false;
		this.addFormDraft = { text: "", deadline: "" };
		this.editingItemId = item.id;
		this.renameFormOpen = false;
		this.editDraft = {
			text: item.text,
			deadline: item.deadline ? moment(item.deadline).format("MM/DD HH:mm") : ""
		};
		this.updateDom(0);
	},

	cancelEditForm () {
		this.editingItemId = null;
		this.editDraft = { text: "", deadline: "" };
		this.updateDom(0);
	},

	submitEditForm (itemId) {
		const text = (this.editDraft.text || "").trim();
		if (!text) {
			alert("Task description is required.");
			return;
		}

		const rawDeadline = (this.editDraft.deadline || "").trim();
		let deadline = null;

		if (rawDeadline) {
			const parsed = this.parseDeadline(rawDeadline);
			if (!parsed) {
				alert("Deadline format not recognized. Try YYYY/MM/DD HH:MM, MM/DD HH:MM, MM/DD, or HH:MM.");
				return;
			}
			deadline = parsed;
		}

		this.sendSocketNotification("UPDATE_ITEM", {
			queueId: this.config.queueId,
			itemId: itemId,
			text: text,
			deadline: deadline
		});
		this.sendNotification("CALENDAR_FETCH");

		this.editingItemId = null;
		this.editDraft = { text: "", deadline: "" };
		this.updateDom(0);
	},

	showRenameForm (currentName) {
		if (this.config.allowRename === false) {
			return;
		}

		this.addFormOpen = false;
		this.editingItemId = null;
		this.renameFormOpen = true;
		this.renameDraft = currentName || this.config.queueName || "";
		this.updateDom(0);
	},

	cancelRenameForm () {
		this.renameFormOpen = false;
		this.renameDraft = this.config.queueName || "";
		this.updateDom(0);
	},

	submitRenameForm () {
		const newName = (this.renameDraft || "").trim();
		if (!newName) {
			alert("List name cannot be empty.");
			return;
		}

		this.renameQueue(newName);
		this.renameFormOpen = false;
		this.renameDraft = newName;
		this.updateDom(0);
	},

	renameQueue (newName) {
		this.sendSocketNotification("RENAME_QUEUE", {
			queueId: this.config.queueId,
			name: newName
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
