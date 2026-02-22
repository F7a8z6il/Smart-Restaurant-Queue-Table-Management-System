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
// Helper to get system setting
async function getSetting(key, defaultValue) {
    try {
        const [rows] = await database_1.default.query('SELECT setting_value FROM system_settings WHERE setting_key = ?', [key]);
        return rows.length > 0 ? rows[0].setting_value : defaultValue;
    }
    catch {
        return defaultValue;
    }
}
// Helper to check if reservations are enabled
async function isReservationEnabled() {
    const value = await getSetting('reservation_enabled', 'true');
    return value === 'true';
}
// Get default reservation duration (for frontend)
router.get('/settings', auth_1.authenticate, async (req, res) => {
    try {
        const defaultDuration = await getSetting('default_reservation_duration', '60');
        const minDuration = await getSetting('min_reservation_duration', '30');
        const maxDuration = await getSetting('max_reservation_duration', '180');
        const reservationEnabled = await getSetting('reservation_enabled', 'true');
        res.json({
            default_duration: parseInt(defaultDuration),
            min_duration: parseInt(minDuration),
            max_duration: parseInt(maxDuration),
            reservation_enabled: reservationEnabled === 'true'
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Error fetching settings' });
    }
});
// Get all reservations (Manager)
router.get('/', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), async (req, res) => {
    try {
        const [reservations] = await database_1.default.query(`
      SELECT t.*, u.name as customer_name, u.contact_info
      FROM restaurant_tables t
      JOIN users u ON t.current_customer_id = u.id
      WHERE t.status = 'Reserved' AND t.reservation_time IS NOT NULL
      ORDER BY t.reservation_time ASC
    `);
        res.json(reservations);
    }
    catch (error) {
        console.error('Error fetching reservations:', error);
        res.status(500).json({ message: 'Error fetching reservations' });
    }
});
// Get customer's reservations
router.get('/my-reservations', auth_1.authenticate, async (req, res) => {
    try {
        const [reservations] = await database_1.default.query(`SELECT * FROM restaurant_tables 
       WHERE current_customer_id = ? AND status = 'Reserved'
       ORDER BY reservation_time ASC`, [req.user?.userId]);
        res.json(reservations);
    }
    catch (error) {
        console.error('Error fetching reservations:', error);
        res.status(500).json({ message: 'Error fetching reservations' });
    }
});
// Make reservation
router.post('/', auth_1.authenticate, [
    (0, express_validator_1.body)('table_id').isInt({ min: 1 }).withMessage('Valid table ID is required'),
    (0, express_validator_1.body)('reservation_time').notEmpty().withMessage('Valid reservation time is required'),
    (0, express_validator_1.body)('party_size').isInt({ min: 1, max: 20 }).withMessage('Party size must be between 1 and 20'),
    (0, express_validator_1.body)('duration').optional().isInt({ min: 1 }).withMessage('Duration must be a positive number')
], async (req, res) => {
    try {
        // Check if reservations are enabled
        if (!(await isReservationEnabled())) {
            return res.status(403).json({ message: 'Reservation system is currently disabled' });
        }
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: errors.array()[0].msg, errors: errors.array() });
        }
        const { table_id, reservation_time, party_size, duration } = req.body;
        const customerId = req.user?.userId;
        if (!customerId) {
            return res.status(401).json({ message: 'User not authenticated' });
        }
        // Get duration settings
        const defaultDuration = parseInt(await getSetting('default_reservation_duration', '60'));
        const minDuration = parseInt(await getSetting('min_reservation_duration', '30'));
        const maxDuration = parseInt(await getSetting('max_reservation_duration', '180'));
        // Use provided duration or default
        let reservationDuration = duration ? parseInt(duration) : defaultDuration;
        // Validate duration range
        if (reservationDuration < minDuration) {
            return res.status(400).json({ message: `Minimum reservation duration is ${minDuration} minutes` });
        }
        if (reservationDuration > maxDuration) {
            return res.status(400).json({ message: `Maximum reservation duration is ${maxDuration} minutes` });
        }
        // Check if table exists, is available, and is enabled
        const [tables] = await database_1.default.query(`SELECT * FROM restaurant_tables WHERE id = ? AND status = 'Available' AND is_enabled = 1`, [table_id]);
        if (tables.length === 0) {
            return res.status(400).json({ message: 'Table not available for reservation' });
        }
        const table = tables[0];
        // Validate capacity
        if (table.capacity < party_size) {
            return res.status(400).json({ message: `Table capacity (${table.capacity}) is insufficient for party size (${party_size})` });
        }
        // Parse the reservation time
        const reservationDate = new Date(reservation_time);
        if (isNaN(reservationDate.getTime())) {
            return res.status(400).json({ message: 'Invalid reservation time format' });
        }
        const now = new Date();
        if (reservationDate <= now) {
            return res.status(400).json({ message: 'Reservation time must be in the future' });
        }
        // Check reservation is not too far in advance
        const maxDaysAhead = parseInt(await getSetting('max_reservation_days_ahead', '30'));
        const maxDate = new Date();
        maxDate.setDate(maxDate.getDate() + maxDaysAhead);
        if (reservationDate > maxDate) {
            return res.status(400).json({ message: `Reservations can only be made up to ${maxDaysAhead} days in advance` });
        }
        // Calculate end time for conflict checking
        const reservationEndTime = new Date(reservationDate.getTime() + reservationDuration * 60 * 1000);
        // Format for MySQL comparison
        const formatForMySQL = (d) => {
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            const hours = String(d.getHours()).padStart(2, '0');
            const mins = String(d.getMinutes()).padStart(2, '0');
            const secs = String(d.getSeconds()).padStart(2, '0');
            return `${year}-${month}-${day} ${hours}:${mins}:${secs}`;
        };
        // Check for conflicting reservations (overlapping time windows)
        const [conflicts] = await database_1.default.query(`SELECT id, reservation_time, reservation_duration FROM restaurant_tables 
       WHERE id = ? AND status = 'Reserved' 
       AND reservation_time IS NOT NULL`, [table_id]);
        for (const conflict of conflicts) {
            const existingStart = new Date(conflict.reservation_time);
            const existingDuration = conflict.reservation_duration || defaultDuration;
            const existingEnd = new Date(existingStart.getTime() + existingDuration * 60 * 1000);
            // Check if time windows overlap
            if (reservationDate < existingEnd && reservationEndTime > existingStart) {
                return res.status(400).json({ message: 'This table has a conflicting reservation at that time' });
            }
        }
        // Check if customer already has a reservation at this time
        const [customerReservations] = await database_1.default.query(`SELECT id, reservation_time, reservation_duration FROM restaurant_tables 
       WHERE current_customer_id = ? AND status = 'Reserved' 
       AND reservation_time IS NOT NULL`, [customerId]);
        for (const existing of customerReservations) {
            const existingStart = new Date(existing.reservation_time);
            const existingDuration = existing.reservation_duration || defaultDuration;
            const existingEnd = new Date(existingStart.getTime() + existingDuration * 60 * 1000);
            if (reservationDate < existingEnd && reservationEndTime > existingStart) {
                return res.status(400).json({ message: 'You already have a reservation at this time' });
            }
        }
        // Convert to MySQL datetime format
        const mysqlDateTime = formatForMySQL(reservationDate);
        console.log('Saving reservation:', {
            table_id,
            customerId,
            reservation_time: mysqlDateTime,
            duration: reservationDuration
        });
        // Make reservation with duration
        await database_1.default.query(`UPDATE restaurant_tables 
       SET status = 'Reserved', current_customer_id = ?, reservation_time = ?, reservation_duration = ?
       WHERE id = ?`, [customerId, mysqlDateTime, reservationDuration, table_id]);
        res.status(201).json({
            message: 'Reservation made successfully',
            duration: reservationDuration
        });
    }
    catch (error) {
        console.error('Error making reservation:', error);
        res.status(500).json({ message: 'Error making reservation' });
    }
});
// Cancel reservation
router.delete('/:tableId', auth_1.authenticate, async (req, res) => {
    try {
        const { tableId } = req.params;
        const customerId = req.user?.userId;
        const userRole = req.user?.role;
        let query = `UPDATE restaurant_tables SET status = 'Available', current_customer_id = NULL, reservation_time = NULL WHERE id = ? AND status = 'Reserved'`;
        const params = [tableId];
        // Customers can only cancel their own reservations
        if (userRole === 'Customer') {
            query += ' AND current_customer_id = ?';
            params.push(customerId);
        }
        const [result] = await database_1.default.query(query, params);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Reservation not found or not authorized' });
        }
        res.json({ message: 'Reservation cancelled successfully' });
    }
    catch (error) {
        console.error('Error cancelling reservation:', error);
        res.status(500).json({ message: 'Error cancelling reservation' });
    }
});
// Confirm reservation (seat customer) - Manager only
router.post('/confirm/:tableId', auth_1.authenticate, (0, auth_1.authorize)('Manager', 'Admin'), async (req, res) => {
    try {
        const { tableId } = req.params;
        // Get reservation details including duration and customer info
        const [reservations] = await database_1.default.query(`SELECT t.*, u.name as customer_name 
       FROM restaurant_tables t
       LEFT JOIN users u ON t.current_customer_id = u.id
       WHERE t.id = ? AND t.status = 'Reserved'`, [tableId]);
        if (reservations.length === 0) {
            return res.status(404).json({ message: 'Reservation not found' });
        }
        const reservation = reservations[0];
        const duration = reservation.reservation_duration || 60;
        // Format current time for MySQL
        const now = new Date();
        const formatForMySQL = (d) => {
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            const hours = String(d.getHours()).padStart(2, '0');
            const mins = String(d.getMinutes()).padStart(2, '0');
            const secs = String(d.getSeconds()).padStart(2, '0');
            return `${year}-${month}-${day} ${hours}:${mins}:${secs}`;
        };
        const [result] = await database_1.default.query(`UPDATE restaurant_tables 
       SET status = 'Occupied', reservation_time = NULL, occupied_at = ?
       WHERE id = ? AND status = 'Reserved'`, [formatForMySQL(now), tableId]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Reservation not found' });
        }
        // Schedule notification for table vacate
        const { scheduleVacateNotification } = await Promise.resolve().then(() => __importStar(require('../services/notificationScheduler')));
        await scheduleVacateNotification(parseInt(tableId), reservation.table_number, reservation.current_customer_id, reservation.customer_name || 'Customer', duration);
        res.json({
            message: 'Customer seated from reservation',
            duration,
            expectedVacateTime: new Date(now.getTime() + duration * 60 * 1000)
        });
    }
    catch (error) {
        console.error('Error confirming reservation:', error);
        res.status(500).json({ message: 'Error confirming reservation' });
    }
});
exports.default = router;
//# sourceMappingURL=reservations.js.map