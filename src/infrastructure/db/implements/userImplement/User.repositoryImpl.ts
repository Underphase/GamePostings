import { logindDTO, registerDTO, User } from '../../../../domain/entities/User.entities';
import { UserRepository } from '../../../../domain/repositories/User.repository';
import prisma from '../../prisma';
import redis from '../../redis/redis-client'
import bcrypt from 'bcrypt';

//utils
import generateCode from '../../../utils/general/generateCode'
import { CannotFindEmail, UserAlreadyExistEmailError, UserAlreadyExistUsernameError, WrongPassword } from '../../../errors/errorTypes/User-Errors'
import { transporter, sendEmail } from '../../../utils/nodemailer/generalNodeMailer';
import { AlreadySended, Expired_Or_Notfound, WrongMatch } from '../../../errors/errorTypes/Redis-Errors'
import { email, jwt } from 'zod'


export class UserRepositoryImpl implements UserRepository {

	async register(DTO: registerDTO): Promise<void> {
		const existUserEmail =  await prisma.user.findUnique({
			where: { email: DTO.email }
		});
		if(existUserEmail) throw new UserAlreadyExistEmailError(DTO.email);

		const existUserUsername =  await prisma.user.findUnique({
			where: { username: DTO.username }
		});
		if(existUserUsername) throw new UserAlreadyExistUsernameError(DTO.username);

		const existCode = await redis.get(`register_code:${DTO.email}`)
		if(existCode) throw new AlreadySended(DTO.email);

		const code = generateCode();
		await redis.setEx(`register_code:${DTO.email}`, 60 * 5, `${code.toString()}`);
		await redis.setEx(
			`register_code_extraData:${DTO.email}`,
			60 * 5,
			JSON.stringify({
				username: DTO.username,
				password: DTO.password
			})
		)
		const transport = transporter('gmail', process.env.MAIL_USER!, process.env.MAIL_PASS!);
		await sendEmail(DTO.email, 'Code', `Ваш код для регистраций: ${code}`, transport);

	}

	async verifyRegister(email: string, code: string): Promise<Omit<User, 'password'>> {
		const savedCode = await redis.get(`register_code:${email}`);
		if(!savedCode) throw new Expired_Or_Notfound(savedCode);
		if(savedCode !== code) throw new WrongMatch(savedCode, code);
		const extraData = await redis.get(`register_code_extraData:${email}`);
		const { username, password } = JSON.parse(extraData!);

		const hashedPass = await bcrypt.hash(password, 10);

		const createdUser = await prisma.user.create({
			data: {
				email: email,
				username: username,
				password: hashedPass
			}
		})

		await redis.del(`register_code:${email}`);
		await redis.del(`register_code_extraData:${email}`);
		

		return new User(
			createdUser.id,
			createdUser.username,
			createdUser.email,
			''
		)
	}

	async login(DTO: logindDTO): Promise<void> {
		const searchUser = await prisma.user.findUnique({
			where: { email: DTO.email }
		});
		if(!searchUser) throw new CannotFindEmail(DTO.email);

		const comparePass = await bcrypt.compare(DTO.password, searchUser.password);
		if(!comparePass) throw new WrongPassword();

		const code = generateCode();
		redis.setEx(`login_code:${DTO.email}`, 60 * 5, `${code.toString()}`);
		redis.setEx(`login_code_extraData:${DTO.email}`, 60 * 5, JSON.stringify(searchUser));

		const transport = transporter('gmail', process.env.MAIL_USER!, process.env.MAIL_PASS!);
		sendEmail(DTO.email, 'Login Code', `Код для входа в аккаунт: ${code}`, transport)
		console.log('Код на вход аккаунта успешно отправлен на почту: ', DTO.email);
	}

	async verifyLogin(email: string, code: string): Promise<Omit<User, 'password'>> {
		const getKey = await redis.get(`login_code:${email}`);
		const extraData = await redis.get(`login_code_extraData:${email}`);
		if(!getKey) throw new Expired_Or_Notfound(getKey);
		if(!extraData) throw new Expired_Or_Notfound(extraData);
		if(getKey !== code) throw new WrongMatch(getKey, code);

		const user = JSON.parse(extraData);

		await redis.del(`login_code:${email}`);
		await redis.del(`login_code_extraData:${email}`);

		

		return new User(
			user.id,
			user.username,
			user.email,
			'',
			user.role
		);
	}
};