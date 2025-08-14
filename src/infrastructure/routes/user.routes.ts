import { UserController } from '../controllers/User.controller';
import { Router } from 'express';

const router = Router();

router.post('/register', UserController.register);
router.post('/registerVerify', UserController.verifyRegister);
router.post('/login', UserController.login);
router.post('/loginVerify', UserController.verifyLogin);
router.get('/logout', UserController.logout);

export default router;