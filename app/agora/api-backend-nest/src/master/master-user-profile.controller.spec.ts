import { MasterUserProfileController } from './master-user-profile.controller';

describe('MasterUserProfileController', () => {
  const service = {
    getPhotoUrl: jest.fn(),
    uploadPhoto: jest.fn(),
    removePhoto: jest.fn(),
  };

  const controller = new MasterUserProfileController(service as any);
  const req = { userPayload: { id: 5, rol: 'admin' } } as any;

  beforeEach(() => jest.clearAllMocks());

  it('getPhoto devuelve photoUrl del usuario autenticado', async () => {
    service.getPhotoUrl.mockResolvedValue('https://cdn.example.com/a.jpg');

    await expect(controller.getPhoto(req)).resolves.toEqual({
      photoUrl: 'https://cdn.example.com/a.jpg',
    });
    expect(service.getPhotoUrl).toHaveBeenCalledWith(5);
  });

  it('uploadPhoto delega archivo y user autenticado', async () => {
    const file = { originalname: 'photo.png' };
    service.uploadPhoto.mockResolvedValue('https://cdn.example.com/b.jpg');

    await expect(controller.uploadPhoto(req, file as any)).resolves.toEqual({
      photoUrl: 'https://cdn.example.com/b.jpg',
    });
    expect(service.uploadPhoto).toHaveBeenCalledWith(5, file);
  });

  it('removePhoto devuelve ok y delega al service', async () => {
    service.removePhoto.mockResolvedValue(undefined);

    await expect(controller.removePhoto(req)).resolves.toEqual({ ok: true });
    expect(service.removePhoto).toHaveBeenCalledWith(5);
  });
});
