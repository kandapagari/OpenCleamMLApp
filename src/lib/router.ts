import { createSignal } from "solid-js";

export type Route =
  | { name: "connection" }
  | { name: "signIn"; serverUrl: string; serverName: string }
  | { name: "projects"; serverUrl: string; serverName: string }
  | {
      name: "tasks";
      serverUrl: string;
      serverName: string;
      projectId: string;
      projectName: string;
    }
  | {
      name: "experiment";
      serverUrl: string;
      serverName: string;
      projectId: string;
      projectName: string;
      taskId: string;
      taskName: string;
    };

const [route, setRoute] = createSignal<Route>({ name: "connection" });

export { route, setRoute };

export function goConnection() {
  setRoute({ name: "connection" });
}

export function goSignIn(serverUrl: string, serverName: string) {
  setRoute({ name: "signIn", serverUrl, serverName });
}

export function goProjects(serverUrl: string, serverName: string) {
  setRoute({ name: "projects", serverUrl, serverName });
}

export function goTasks(
  serverUrl: string,
  serverName: string,
  projectId: string,
  projectName: string,
) {
  setRoute({ name: "tasks", serverUrl, serverName, projectId, projectName });
}

export function goExperiment(
  serverUrl: string,
  serverName: string,
  projectId: string,
  projectName: string,
  taskId: string,
  taskName: string,
) {
  setRoute({
    name: "experiment",
    serverUrl,
    serverName,
    projectId,
    projectName,
    taskId,
    taskName,
  });
}
