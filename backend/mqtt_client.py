import os
import paho.mqtt.client as mqtt
import json
import logging
import threading
from typing import Callable

logger = logging.getLogger(__name__)

MQTT_BROKER = os.getenv("MQTT_BROKER", "10.183.234.253")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
MQTT_TOPIC = os.getenv("MQTT_TOPIC", "railway/foreign_body/detect")

_subscriber_instance: "MQTTSubscriber | None" = None


def get_subscriber() -> "MQTTSubscriber | None":
    """返回当前活跃的 MQTTSubscriber 实例（用于 /health 查询连接状态）。"""
    return _subscriber_instance


class MQTTSubscriber:
    def __init__(self, on_message_callback: Callable):
        global _subscriber_instance
        self.client = mqtt.Client()
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_message = on_message_callback
        self._thread = None
        self.connected = False
        _subscriber_instance = self

    def on_connect(self, client, userdata, flags, rc):
        if rc == 0:
            self.connected = True
            logger.info("成功连接到 Broker: %s:%d", MQTT_BROKER, MQTT_PORT)
            client.subscribe(MQTT_TOPIC)
            logger.info("已订阅主题: %s", MQTT_TOPIC)
        else:
            self.connected = False
            logger.error("连接失败，返回码: %d", rc)

    def on_disconnect(self, client, userdata, rc):
        self.connected = False
        if rc != 0:
            logger.warning("与 Broker 意外断开 (rc=%d)，尝试重连...", rc)
            client.reconnect()

    def start(self):
        self._thread = threading.Thread(target=self._connect_and_loop, daemon=True)
        self._thread.start()
        logger.info("订阅服务已启动（后台连接中）")

    def _connect_and_loop(self):
        try:
            self.client.connect(MQTT_BROKER, MQTT_PORT, 60)
            logger.info("成功连接到 Broker: %s:%d", MQTT_BROKER, MQTT_PORT)
            self.client.loop_forever()
        except Exception as e:
            self.connected = False
            logger.error("连接 Broker 失败: %s", e)
            logger.warning("后端仍可正常提供 API 服务，但不会接收 MQTT 数据")

    def stop(self):
        global _subscriber_instance
        self.client.disconnect()
        self.connected = False
        _subscriber_instance = None
        logger.info("订阅服务已停止")
