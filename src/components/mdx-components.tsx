// 서버 모듈이어야 한다 — "use client" 를 붙이면 서버의 compileMDX 가 이 객체에서 pre/table 을 꺼내지 못해
// 아무 표시 없이 기본 태그로 그려진다 (코드 복사 버튼이 한 번도 나오지 않았던 원인). 상호작용은 CodeBlock 쪽에 있다.
import { CodeBlock } from "./code-block";

function CustomPre({ children, ...props }: React.ComponentProps<"pre">) {
  return <CodeBlock {...props}>{children}</CodeBlock>;
}

/** 좁은 화면에서 넓은 표가 페이지 전체를 옆으로 밀지 않도록 표만 따로 가로 스크롤한다. */
function CustomTable(props: React.ComponentProps<"table">) {
  return (
    <div className="table-scroll">
      <table {...props} />
    </div>
  );
}

export const mdxComponents = {
  pre: CustomPre,
  table: CustomTable,
};
