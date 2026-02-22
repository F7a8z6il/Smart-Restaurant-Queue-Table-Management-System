"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const database_1 = require("./config/database");
const auth_1 = __importDefault(require("./routes/auth"));
const tables_1 = __importDefault(require("./routes/tables"));
const queue_1 = __importDefault(require("./routes/queue"));
const reservations_1 = __importDefault(require("./routes/reservations"));
const analytics_1 = __importDefault(require("./routes/analytics"));
const admin_1 = __importDefault(require("./routes/admin"));
const chatbot_1 = __importDefault(require("./routes/chatbot"));
const notifications_1 = __importDefault(require("./routes/notifications"));
dotenv_1.default.config();
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3001;
// Middleware
app.use((0, cors_1.default)());
app.use(express_1.default.json());
// Request logging middleware
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
});
// Routes
app.use('/api/auth', auth_1.default);
app.use('/api/tables', tables_1.default);
app.use('/api/queue', queue_1.default);
app.use('/api/reservations', reservations_1.default);
app.use('/api/analytics', analytics_1.default);
app.use('/api/admin', admin_1.default);
app.use('/api/chatbot', chatbot_1.default);
app.use('/api/notifications', notifications_1.default);
// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});
// 404 handler
app.use((req, res) => {
    res.status(404).json({ message: 'Endpoint not found' });
});
// Global error handler (must be after routes)
app.use(async (err, req, res, next) => {
    console.error('Global error:', err);
    // Log error to database
    const authReq = req;
    await (0, database_1.logError)('UNHANDLED_ERROR', err.message, err.stack, authReq.user?.userId, req.path);
    // Send appropriate response
    if (res.headersSent) {
        return next(err);
    }
    res.status(500).json({
        message: 'Internal server error',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});
// Handle uncaught exceptions
process.on('uncaughtException', async (err) => {
    console.error('Uncaught Exception:', err);
    await (0, database_1.logError)('UNCAUGHT_EXCEPTION', err.message, err.stack);
    process.exit(1);
});
// Handle unhandled promise rejections
process.on('unhandledRejection', async (reason) => {
    console.error('Unhandled Rejection:', reason);
    await (0, database_1.logError)('UNHANDLED_REJECTION', reason?.message || String(reason), reason?.stack);
});
// Initialize database and start server
(0, database_1.initDatabase)()
    .then(() => {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
        console.log(`Health check: http://localhost:${PORT}/api/health`);
    });
})
    .catch(async (error) => {
    console.error('Failed to initialize database:', error);
    await (0, database_1.logError)('DB_INIT_ERROR', error.message, error.stack);
    process.exit(1);
});
//# sourceMappingURL=index.js.map