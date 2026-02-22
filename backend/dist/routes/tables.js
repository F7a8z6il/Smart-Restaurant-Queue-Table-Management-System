"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const database_1 = __importDefault(require("../config/database"));
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
// Get all tables
router.get('/', auth_1.authenticate, async (req, res) => {
    try {
        const [tables] = await database_1.default.query(`
      SELECT t.*, u.name as customer_name 
      FROM restaurant_tables t 
      LEFT JOIN users u ON t.current_customer_id = u.id
      ORDER BY t.table_number
    `);
        res.json(tables);
    }
    catch (error) {
        console.error('Error fetching tables:', error);
        res.status(500).json({ message: 'Error fetching tables' });
    }
});
// Get single table by ID
router.get('/:id', auth_1.authenticate, [
    (0, express_validator_1.param)('id').isInt().withMessage('Valid table ID is required')
], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }
        const { id } = req.params;
        const [tables] = await database_1.default.query(`
      SELECT t.*, u.name as customer_name 
      FROM restaurant_tables t 
      LEFT JOIN users u ON t.current_customer_id = u.id
      WHERE t.id = ?
    `, [id]);
        if (tables.length === 0) {
            return res.status(404).json({ message: 'Table not found' });
        }
        res.json(tables[0]);
    }
    catch (error) {
        console.error('Error fetching table:', error);
        res.status(500).json({ message: 'Error fetching table' });
    }
});
// Get available tables
router.get('/status/available', auth_1.authenticate, async (req, res) => {
    try {
        const { capacity, type } = req.query;
        let query = `SELECT * FROM restaurant_tables WHERE status = 'Available'`;
        const params = [];
        if (capacity) {
            query += ' AND capacity >= ?';
            params.push(Number(capacity));
        }
        if (type && type !== '') {
            query += ' AND type = ?';
            params.push(type);
        }
        query += ' ORDER BY table_number';
        const [tables] = await database_1.default.query(query, params);
        res.json(tables);
    }
    catch (error) {
        console.error('Error fetching available tables:', error);
        res.status(500).json({ message: 'Error fetching available tables' });
    }
});
// Add table (Manager only)
router.post('/', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), [
    (0, express_validator_1.body)('table_number').isInt({ min: 1 }).withMessage('Valid table number is required'),
    (0, express_validator_1.body)('capacity').isInt({ min: 1 }).withMessage('Capacity must be at least 1'),
    (0, express_validator_1.body)('type').isIn(['Regular', 'VIP']).withMessage('Type must be Regular or VIP')
], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }
        const { table_number, capacity, type } = req.body;
        const [existing] = await database_1.default.query('SELECT id FROM restaurant_tables WHERE table_number = ?', [table_number]);
        if (existing.length > 0) {
            return res.status(400).json({ message: 'Table number already exists' });
        }
        await database_1.default.query('INSERT INTO restaurant_tables (table_number, capacity, type) VALUES (?, ?, ?)', [table_number, capacity, type]);
        res.status(201).json({ message: 'Table added successfully' });
    }
    catch (error) {
        console.error('Error adding table:', error);
        res.status(500).json({ message: 'Error adding table' });
    }
});
// Update table (Manager only)
router.put('/:id', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), [
    (0, express_validator_1.param)('id').isInt().withMessage('Valid table ID is required'),
    (0, express_validator_1.body)('table_number').isInt({ min: 1 }).withMessage('Table number must be a positive integer'),
    (0, express_validator_1.body)('capacity').isInt({ min: 1, max: 50 }).withMessage('Capacity must be between 1 and 50'),
    (0, express_validator_1.body)('type').isIn(['Regular', 'VIP']).withMessage('Type must be Regular or VIP'),
    (0, express_validator_1.body)('status').isIn(['Available', 'Occupied', 'Reserved']).withMessage('Invalid status')
], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
        }
        const { id } = req.params;
        const { table_number, capacity, type, status } = req.body;
        // Check if table exists
        const [existing] = await database_1.default.query('SELECT * FROM restaurant_tables WHERE id = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ message: 'Table not found' });
        }
        // Check table number uniqueness (if changing)
        if (table_number !== existing[0].table_number) {
            const [duplicate] = await database_1.default.query('SELECT id FROM restaurant_tables WHERE table_number = ? AND id != ?', [table_number, id]);
            if (duplicate.length > 0) {
                return res.status(400).json({ message: 'Table number already exists' });
            }
        }
        // Validate status transition
        const currentStatus = existing[0].status;
        const validTransitions = {
            'Available': ['Occupied', 'Reserved'],
            'Occupied': ['Available'],
            'Reserved': ['Available', 'Occupied']
        };
        if (status !== currentStatus && !validTransitions[currentStatus]?.includes(status)) {
            return res.status(400).json({
                message: `Invalid status transition from ${currentStatus} to ${status}`
            });
        }
        // Clear customer data if setting to Available
        let query = 'UPDATE restaurant_tables SET table_number = ?, capacity = ?, type = ?, status = ?';
        const params = [table_number, capacity, type, status];
        if (status === 'Available') {
            query += ', current_customer_id = NULL, reservation_time = NULL, occupied_at = NULL, reservation_duration = NULL';
            // Cancel any scheduled notification for this table
            const { cancelNotification } = await Promise.resolve().then(() => __importStar(require('../services/notificationScheduler')));
            cancelNotification(parseInt(id));
        }
        query += ' WHERE id = ?';
        params.push(id);
        await database_1.default.query(query, params);
        res.json({ message: 'Table updated successfully' });
    }
    catch (error) {
        console.error('Error updating table:', error);
        res.status(500).json({ message: 'Error updating table' });
    }
});
// Delete table (Manager only)
router.delete('/:id', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), async (req, res) => {
    try {
        const { id } = req.params;
        const [result] = await database_1.default.query('DELETE FROM restaurant_tables WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Table not found' });
        }
        res.json({ message: 'Table deleted successfully' });
    }
    catch (error) {
        console.error('Error deleting table:', error);
        res.status(500).json({ message: 'Error deleting table' });
    }
});
// Update table status (Manager only) - with valid transitions
router.patch('/:id/status', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), [
    (0, express_validator_1.param)('id').isInt().withMessage('Valid table ID is required'),
    (0, express_validator_1.body)('status').isIn(['Available', 'Occupied', 'Reserved']).withMessage('Invalid status')
], async (req, res) => {
    try {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: errors.array()[0].msg });
        }
        const { id } = req.params;
        const { status, customer_id } = req.body;
        // Get current table status
        const [tables] = await database_1.default.query('SELECT * FROM restaurant_tables WHERE id = ?', [id]);
        if (tables.length === 0) {
            return res.status(404).json({ message: 'Table not found' });
        }
        const currentStatus = tables[0].status;
        // Validate status transition
        const validTransitions = {
            'Available': ['Occupied', 'Reserved'],
            'Occupied': ['Available'],
            'Reserved': ['Available', 'Occupied']
        };
        if (status !== currentStatus && !validTransitions[currentStatus]?.includes(status)) {
            return res.status(400).json({
                message: `Invalid status transition from ${currentStatus} to ${status}`
            });
        }
        let query = 'UPDATE restaurant_tables SET status = ?';
        const params = [status];
        if (status === 'Available') {
            query += ', current_customer_id = NULL, reservation_time = NULL, occupied_at = NULL, reservation_duration = NULL';
            // Cancel any scheduled notification for this table
            const { cancelNotification } = await Promise.resolve().then(() => __importStar(require('../services/notificationScheduler')));
            cancelNotification(parseInt(id));
        }
        else if (customer_id) {
            // Validate customer exists
            const [customers] = await database_1.default.query('SELECT id FROM users WHERE id = ?', [customer_id]);
            if (customers.length === 0) {
                return res.status(400).json({ message: 'Customer not found' });
            }
            query += ', current_customer_id = ?';
            params.push(customer_id);
        }
        query += ' WHERE id = ?';
        params.push(id);
        await database_1.default.query(query, params);
        res.json({ message: 'Table status updated successfully' });
    }
    catch (error) {
        console.error('Error updating table status:', error);
        res.status(500).json({ message: 'Error updating table status' });
    }
});
exports.default = router;
//# sourceMappingURL=tables.js.map