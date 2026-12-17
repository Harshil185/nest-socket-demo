import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
  WebSocketServer,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ChatService } from './chat.service';

interface User {
  socketId: string;
  username: string;
}

@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;

  private users: Map<string, User> = new Map();
  private rooms: Set<string> = new Set();
  private roomUsers: Map<string, Map<string, User>> = new Map();

  constructor(private chatService: ChatService) {}

  handleConnection(client: Socket) {
    console.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    const disconnectedUser = this.users.get(client.id);
    this.users.delete(client.id);

    for (const [room, members] of this.roomUsers.entries()) {
      if (!members.has(client.id)) continue;

      const member = members.get(client.id);
      members.delete(client.id);

      client.to(room).emit('userStopTyping', {
        username: member?.username || disconnectedUser?.username || 'A user',
      });

      if (members.size === 0) {
        this.roomUsers.delete(room);
        this.rooms.delete(room);
      } else {
        this.server.to(room).emit('roomUpdate', {
          room,
          users: Array.from(members.values()),
        });
        client.to(room).emit('user-left', {
          message: `${member?.username || 'A user'} left the chat.`,
          timestamp: new Date().toISOString(),
        });
      }
    }

    console.log(
      `Client disconnected: ${disconnectedUser?.username || client.id}`,
    );
  }

  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { room: string; username: string },
  ) {
    const room = data?.room?.trim();
    const username = data?.username?.trim();

    if (!room || !username) {
      client.emit('error', { message: 'Room and username are required.' });
      return;
    }

    const previousMessages = await this.chatService.getRoomMessages(
      room,
      username,
    );

    const user: User = { socketId: client.id, username };
    this.users.set(client.id, user);
    this.rooms.add(room);

    if (!this.roomUsers.has(room)) {
      this.roomUsers.set(room, new Map());
    }
    this.roomUsers.get(room)!.set(client.id, user);

    await this.chatService.addUser(client.id, username);
    client.join(room);

    client.emit('previousMessages', previousMessages);

    this.server.to(room).emit('roomUpdate', {
      room,
      users: Array.from(this.roomUsers.get(room)!.values()),
    });

    client.to(room).emit('user-joined', {
      message: `${username} joined the chat.`,
      timestamp: new Date().toISOString(),
    });

    console.log(`${username} joined room: ${room}`);
  }

  @SubscribeMessage('leaveRoom')
  handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() roomName: string,
  ) {
    const room = roomName?.trim();
    if (!room) return;

    const members = this.roomUsers.get(room);
    const leavingUser = members?.get(client.id);

    if (members && leavingUser) {
      members.delete(client.id);

      client.to(room).emit('userStopTyping', {
        username: leavingUser.username,
      });

      if (members.size === 0) {
        this.roomUsers.delete(room);
        this.rooms.delete(room);
      } else {
        this.server.to(room).emit('roomUpdate', {
          room,
          users: Array.from(members.values()),
        });
        client.to(room).emit('user-left', {
          message: `${leavingUser.username} left the chat.`,
          timestamp: new Date().toISOString(),
        });
      }
    }

    client.leave(room);
    console.log(`${leavingUser?.username || client.id} left room: ${room}`);
  }

  @SubscribeMessage('sendMessage')
  async handleMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { room: string; message: string },
  ) {
    const room = data?.room?.trim();
    const message = data?.message?.trim();

    if (!room || !message) return;

    const user = this.roomUsers.get(room)?.get(client.id);
    if (!user) {
      client.emit('error', { message: `You are not in the room: ${room}` });
      return;
    }

    await this.chatService.saveMessage(room, user.username, message);

    client.to(room).emit('userStopTyping', { username: user.username });

    this.server.to(room).emit('newMessage', {
      sender: user.username,
      message,
      createdAt: new Date().toISOString(),
    });
  }

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { room: string },
  ) {
    const user = this.roomUsers.get(data?.room)?.get(client.id);
    if (!user) return;

    client.to(data.room).emit('userTyping', { username: user.username });
  }

  @SubscribeMessage('stopTyping')
  handleStopTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { room: string },
  ) {
    const user = this.roomUsers.get(data?.room)?.get(client.id);
    if (!user) return;

    client.to(data.room).emit('userStopTyping', { username: user.username });
  }
}