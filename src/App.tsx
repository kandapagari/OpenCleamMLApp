import { Show, Switch, Match, lazy, Suspense } from "solid-js";
import { route } from "./lib/router";
import ConnectionPage from "./pages/ConnectionPage";
import SignInPage from "./pages/SignInPage";
import ProjectsPage from "./pages/ProjectsPage";
import TasksPage from "./pages/TasksPage";

const ExperimentPage = lazy(() => import("./pages/ExperimentPage"));

export default function App() {
  return (
    <Switch fallback={<ConnectionPage />}>
      <Match when={route().name === "connection"}>
        <ConnectionPage />
      </Match>
      <Match when={route().name === "signIn"}>
        <Show when={route().name === "signIn" && route()} keyed>
          {(r) => {
            const s = r as Extract<typeof r, { name: "signIn" }>;
            return <SignInPage serverUrl={s.serverUrl} serverName={s.serverName} />;
          }}
        </Show>
      </Match>
      <Match when={route().name === "projects"}>
        <Show when={route().name === "projects" && route()} keyed>
          {(r) => {
            const s = r as Extract<typeof r, { name: "projects" }>;
            return (
              <ProjectsPage serverUrl={s.serverUrl} serverName={s.serverName} />
            );
          }}
        </Show>
      </Match>
      <Match when={route().name === "tasks"}>
        <Show when={route().name === "tasks" && route()} keyed>
          {(r) => {
            const s = r as Extract<typeof r, { name: "tasks" }>;
            return (
              <TasksPage
                serverUrl={s.serverUrl}
                serverName={s.serverName}
                projectId={s.projectId}
                projectName={s.projectName}
              />
            );
          }}
        </Show>
      </Match>
      <Match when={route().name === "experiment"}>
        <Suspense
          fallback={
            <div class="page flex max-w-[100dvw] items-center justify-center p-8 text-muted">
              Loading experiment…
            </div>
          }
        >
          <Show when={route().name === "experiment" && route()} keyed>
            {(r) => {
              const s = r as Extract<typeof r, { name: "experiment" }>;
              return (
                <ExperimentPage
                  serverUrl={s.serverUrl}
                  serverName={s.serverName}
                  projectId={s.projectId}
                  projectName={s.projectName}
                  taskId={s.taskId}
                  taskName={s.taskName}
                />
              );
            }}
          </Show>
        </Suspense>
      </Match>
    </Switch>
  );
}
