import os
import paho.mqtt.client as mqtt
import json
import logging
import threading
import time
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
    MAX_RECONNECT_DELAY = 60

    def __init__(self, on_message_callback: Callable):
        global _subscriber_instance
        self.client = mqtt.Client()
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_message = on_message_callback
        self._thread = None
        self._stop_event = threading.Event()
        self._reconnect_delay = 1
        self.connected = False
        _subscriber_instance = self

    def on_connect(self, client, userdata, flags, rc):
        if rc == 0:
            self.connected = True
            self._reconnect_delay = 1
            logger.info("成功连接到 Broker: %s:%d", MQTT_BROKER, MQTT_PORT)
            client.subscribe(MQTT_TOPIC)
            logger.info("已订阅主题: %s", MQTT_TOPIC)
        else:
            self.connected = False
            logger.error("连接失败，返回码: %d", rc)

    def on_disconnect(self, client, userdata, rc):
        self.connected = False
        if rc != 0 and not self._stop_event.is_set():
            logger.warning("与 Broker 意外断开 (rc=%d)，%ds 后重连...", rc, self._reconnect_delay)
            time.sleep(self._reconnect_delay)
            self._reconnect_delay = min(self._reconnect_delay * 2, self.MAX_RECONNECT_DELAY)
            try:
                client.reconnect()
            except Exception as e:
                logger.error("重连失败: %s", e)

    def start(self):
        self._stop_event.clear()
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
        self._stop_event.set()
        self.client.disconnect()
        self.connected = False
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=5)
        _subscriber_instance = None
        logger.info("订阅服务已停止")
