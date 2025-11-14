// db.js - IndexedDB setup and utilities for POS system
let db;

const dbRequest = indexedDB.open('POS', 1);

let dbPromise = new Promise((resolve, reject) => {
    dbRequest.onupgradeneeded = function(event) {
        const db = event.target.result;

        if (!db.objectStoreNames.contains('inventory')) {
            const inventoryStore = db.createObjectStore('inventory', { keyPath: 'id', autoIncrement: true });
            inventoryStore.createIndex('name', 'name', { unique: false });
            inventoryStore.createIndex('category', 'category', { unique: false });
        }

        if (!db.objectStoreNames.contains('sales')) {
            const salesStore = db.createObjectStore('sales', { keyPath: 'id', autoIncrement: true });
            salesStore.createIndex('date', 'date', { unique: false });
        }

        if (!db.objectStoreNames.contains('journals')) {
            const journalsStore = db.createObjectStore('journals', { keyPath: 'id', autoIncrement: true });
            journalsStore.createIndex('date', 'date', { unique: false });
            journalsStore.createIndex('type', 'type', { unique: false });
        }

        if (!db.objectStoreNames.contains('audit_logs')) {
            const auditStore = db.createObjectStore('audit_logs', { keyPath: 'id', autoIncrement: true });
            auditStore.createIndex('date', 'date', { unique: false });
        }
    };

    dbRequest.onsuccess = function(event) {
        db = event.target.result;
        console.log('Database opened successfully');
        resolve();
    };

    dbRequest.onerror = function(event) {
        console.error('Database error:', event.target.errorCode);
        reject(event.target.error);
    };
});

// --- Inventory CRUD ---
async function addInventoryItem(item) {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['inventory'], 'readwrite');
        const store = transaction.objectStore('inventory');
        const request = store.add(item);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

async function getAllInventory() {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['inventory'], 'readonly');
        const store = transaction.objectStore('inventory');
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function putInventoryItem(item) {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['inventory'], 'readwrite');
        const store = transaction.objectStore('inventory');
        const request = store.put(item);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

async function deleteInventoryItem(id) {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['inventory'], 'readwrite');
        const store = transaction.objectStore('inventory');
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

async function updateInventoryStock(id, newStock) {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['inventory'], 'readwrite');
        const store = transaction.objectStore('inventory');
        const request = store.get(id);
        request.onsuccess = () => {
            const item = request.result;
            if (!item) return reject('Item not found');
            item.stock = newStock;
            const updateReq = store.put(item);
            updateReq.onsuccess = () => resolve();
            updateReq.onerror = () => reject(updateReq.error);
        };
        request.onerror = () => reject(request.error);
    });
}

// --- Sales ---
async function addSale(sale) {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['sales'], 'readwrite');
        const store = transaction.objectStore('sales');
        const request = store.add(sale);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

async function getAllSales() {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['sales'], 'readonly');
        const store = transaction.objectStore('sales');
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// --- Journals ---
async function addJournalEntry(entry) {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['journals'], 'readwrite');
        const store = transaction.objectStore('journals');
        const request = store.add(entry);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

async function getAllJournals() {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['journals'], 'readonly');
        const store = transaction.objectStore('journals');
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// --- Audit Logs ---
async function addAuditLog(log) {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['audit_logs'], 'readwrite');
        const store = transaction.objectStore('audit_logs');
        const request = store.add(log);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

async function getAllAuditLogs() {
    await dbPromise;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['audit_logs'], 'readonly');
        const store = transaction.objectStore('audit_logs');
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}
