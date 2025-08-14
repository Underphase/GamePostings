export class User {
	constructor(
	public id: number,
	public username: string,
	public email: string,
	public password: string,
	public role: Role = Role.USER
	) {};

}

export enum Role {
  USER = 'USER',
  CONTENT_ADMIN = 'CONTENT_ADMIN',
  OWNER = 'OWNER',
}

export type registerDTO = Omit<User, 'id'> & { role?: Role }
export type logindDTO = Omit<User, 'id' | 'username'>