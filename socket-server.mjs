import { createServer } from "http";
import { Server } from "socket.io";

const PORT = process.env.SOCKET_PORT ? parseInt(process.env.SOCKET_PORT) : 3002;
const httpServer = createServer();
const io = new Server(httpServer, {
  cors: { origin: "*" },
});

let state = null;

io.on("connection", (socket) => {
  if (state) {
    socket.emit("state:update", state);
  }

  socket.on("state:update", (newState) => {
    state = newState;
    socket.broadcast.emit("state:update", newState);
  });
});

httpServer.listen(PORT, () => {
  console.log(`[socket] Server running on port ${PORT}`);
});
