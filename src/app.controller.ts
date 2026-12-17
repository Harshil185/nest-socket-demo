import { Controller, Get, Next, Res, Req } from '@nestjs/common';
import { AppService } from './app.service';
import { NextFunction, Response, Request } from 'express';
import { extname, join } from 'path';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(@Res() res: Response) {
    return res.sendFile(join(process.cwd(), 'public', 'index.html'));
  }

  @Get('*')
  serveStatic(@Res() res: Response, @Req() req: Request, @Next() next: NextFunction) {
    if (extname(req.path)) {
      return res.sendFile(
        req.path.replace(/^\/+/, ''),
        { root: join(process.cwd(), 'public') },
        error => {
          if (!error) {
            return;
          }

          if (('status' in error && error.status === 404) || ('code' in error && error.code === 'ENOENT')) {
            res.sendStatus(404);
            return;
          }

          next(error);
        },
      );
    }

    return res.sendFile(join(process.cwd(), 'public', 'index.html'));
  }
}
