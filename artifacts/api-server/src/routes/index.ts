import { Router, type IRouter } from "express";
import healthRouter from "./health";
import availabilityRouter from "./availability";
import requestsRouter from "./requests";
import scheduleRouter from "./schedule";
import workspaceRouter from "./workspace";

const router: IRouter = Router();

router.use(healthRouter);
router.use(workspaceRouter);
router.use(scheduleRouter);
router.use(availabilityRouter);
router.use(requestsRouter);

export default router;
