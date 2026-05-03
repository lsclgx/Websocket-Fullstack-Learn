from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from typing import Dict, List
import json
import asyncio
import time
from datetime import datetime
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Enterprise WebSocket Server")

class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
        self.user_info: Dict[str, dict] = {}

    async def connect(self, websocket: WebSocket, client_id: str):
        await websocket.accept()
        self.active_connections[client_id] = websocket
        self.user_info[client_id] = {
            "connected_at": datetime.now().isoformat(),
            "last_heartbeat": datetime.now().isoformat()
        }
        logger.info(f"Client {client_id} connected. Total connections: {len(self.active_connections)}")

    def disconnect(self, client_id: str):
        if client_id in self.active_connections:
            del self.active_connections[client_id]
            if client_id in self.user_info:
                del self.user_info[client_id]
            logger.info(f"Client {client_id} disconnected. Total connections: {len(self.active_connections)}")

    async def send_personal_message(self, message: dict, client_id: str):
        if client_id in self.active_connections:
            try:
                await self.active_connections[client_id].send_json(message)
            except Exception as e:
                logger.error(f"Error sending message to {client_id}: {e}")
                self.disconnect(client_id)

    async def broadcast(self, message: dict, exclude_client: str = None):
        disconnected_clients = []
        for client_id, connection in self.active_connections.items():
            if exclude_client and client_id == exclude_client:
                continue
            try:
                await connection.send_json(message)
            except Exception as e:
                logger.error(f"Error broadcasting to {client_id}: {e}")
                disconnected_clients.append(client_id)
        
        for client_id in disconnected_clients:
            self.disconnect(client_id)

    def update_heartbeat(self, client_id: str):
        if client_id in self.user_info:
            self.user_info[client_id]["last_heartbeat"] = datetime.now().isoformat()

    def get_connection_info(self) -> List[dict]:
        return [
            {
                "client_id": client_id,
                **info
            }
            for client_id, info in self.user_info.items()
        ]

manager = ConnectionManager()

@app.get("/")
async def get():
    return {"message": "Enterprise WebSocket Server", "status": "running"}

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "active_connections": len(manager.active_connections)
    }

@app.websocket("/ws/{client_id}")
async def websocket_endpoint(websocket: WebSocket, client_id: str):
    await manager.connect(websocket, client_id)
    
    try:
        await manager.send_personal_message({
            "type": "connection",
            "status": "connected",
            "client_id": client_id,
            "message": "Successfully connected to server",
            "timestamp": datetime.now().isoformat()
        }, client_id)

        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            
            message_type = message.get("type")
            
            if message_type == "heartbeat":
                manager.update_heartbeat(client_id)
                await manager.send_personal_message({
                    "type": "heartbeat_ack",
                    "timestamp": datetime.now().isoformat()
                }, client_id)
            
            elif message_type == "chat":
                chat_message = {
                    "type": "chat",
                    "sender": client_id,
                    "content": message.get("content", ""),
                    "timestamp": datetime.now().isoformat()
                }
                await manager.broadcast(chat_message, exclude_client=client_id)
                await manager.send_personal_message({
                    "type": "chat_sent",
                    "content": message.get("content", ""),
                    "timestamp": datetime.now().isoformat()
                }, client_id)
            
            elif message_type == "private_message":
                target_client = message.get("target_client")
                if target_client and target_client in manager.active_connections:
                    await manager.send_personal_message({
                        "type": "private_message",
                        "sender": client_id,
                        "content": message.get("content", ""),
                        "timestamp": datetime.now().isoformat()
                    }, target_client)
                    await manager.send_personal_message({
                        "type": "message_sent",
                        "target": target_client,
                        "content": message.get("content", ""),
                        "timestamp": datetime.now().isoformat()
                    }, client_id)
                else:
                    await manager.send_personal_message({
                        "type": "error",
                        "message": f"Client {target_client} not found",
                        "timestamp": datetime.now().isoformat()
                    }, client_id)
            
            elif message_type == "get_users":
                await manager.send_personal_message({
                    "type": "user_list",
                    "users": manager.get_connection_info(),
                    "timestamp": datetime.now().isoformat()
                }, client_id)
            
            elif message_type == "ping":
                await manager.send_personal_message({
                    "type": "pong",
                    "timestamp": datetime.now().isoformat()
                }, client_id)
            
            else:
                await manager.send_personal_message({
                    "type": "error",
                    "message": f"Unknown message type: {message_type}",
                    "timestamp": datetime.now().isoformat()
                }, client_id)

    except WebSocketDisconnect:
        manager.disconnect(client_id)
        await manager.broadcast({
            "type": "user_left",
            "client_id": client_id,
            "timestamp": datetime.now().isoformat()
        })
    except Exception as e:
        logger.error(f"Error in websocket connection for {client_id}: {e}")
        manager.disconnect(client_id)

async def broadcast_server_time():
    while True:
        await asyncio.sleep(10)
        await manager.broadcast({
            "type": "server_time",
            "time": datetime.now().isoformat(),
            "active_users": len(manager.active_connections)
        })

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(broadcast_server_time())
    logger.info("Server started successfully")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)